import { isTimeout } from '@/lib/net';
import { useEffect } from 'react';
import type { HealthDataState } from '@/types/health';
import {
  loadCloudSyncConfig,
  saveCloudSyncConfig,
  syncCloudVault,
} from '@/lib/cloudSync';
import { useHealthStore } from '@/store/useHealthStore';

const PUSH_DEBOUNCE_MS = 1800;
const POLL_INTERVAL_MS = 45_000;

function computeSyncFingerprint(state: HealthDataState): string {
  return JSON.stringify({
    version: state.version,
    profile: state.profile,
    showDemoBanner: state.preferences?.showDemoBanner ?? false,
    favoriteFoodIds: state.favoriteFoodIds,
    customFoods: state.customFoods,
    mealTemplates: state.mealTemplates,
    foodLogs: state.foodLogs,
    weightLogs: state.weightLogs,
    bodyMeasurements: state.bodyMeasurements,
    waterLogs: state.waterLogs,
    exerciseLogs: state.exerciseLogs,
    sleepLogs: state.sleepLogs,
    dailySteps: state.dailySteps,
    habits: state.habits,
    habitCheckIns: state.habitCheckIns,
    streakFreezeDates: state.streakFreezeDates,
    fastingSessions: state.fastingSessions,
    checkInHistory: state.checkInHistory,
    commandPaletteConfig: state.commandPaletteConfig,
    deletedIds: state.deletedIds ?? {},
  });
}

/**
 * Headless background cloud sync lifecycle manager.
 * - Pulls remote encrypted updates on launch, tab focus, online restore, and every 45s.
 * - Debounces local health data edits (1.8s) and pushes E2EE snapshots automatically.
 * - Automatically handles 409 conflicts via smart union merge + retry.
 */
export function CloudSyncManager() {
  useEffect(() => {
    let active = true;
    let connectionId = 0;
    let inFlight = false;
    let queuedMerge = false;
    let queuedManual = false;
    let localDirty = false;
    let lastFingerprint = computeSyncFingerprint(useHealthStore.getState().getHealthDataSnapshot());
    let pushTimer: ReturnType<typeof setTimeout> | undefined;

    const runSync = async (
      mode: 'connect' | 'pull' | 'push',
      opts: { notifyOnChange?: boolean; notifyAlways?: boolean } = {},
    ) => {
      const cfg = loadCloudSyncConfig();
      const store = useHealthStore.getState();

      if (!cfg.enabled || cfg.passphrase.trim().length < 4) {
        store.setCloudSyncMeta({
          cloudSyncEnabled: false,
          cloudSyncStatus: 'off',
          cloudSyncError: null,
        });
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        store.setCloudSyncMeta({
          cloudSyncEnabled: true,
          cloudSyncStatus: 'offline',
          cloudSyncError: '当前处于离线状态，联网后自动同步',
        });
        return;
      }

      if (inFlight) {
        if (mode === 'push') queuedMerge = true;
        if (opts.notifyAlways) queuedManual = true;
        return;
      }

      inFlight = true;
      const requestConnection = connectionId;
      const stillConnected = () => {
        const current = loadCloudSyncConfig();
        return active && requestConnection === connectionId && current.enabled && current.serverUrl === cfg.serverUrl &&
          current.namespace === cfg.namespace && current.passphrase === cfg.passphrase;
      };
      store.setCloudSyncMeta({
        cloudSyncEnabled: true,
        cloudSyncStatus: 'syncing',
        cloudSyncError: null,
      });

      try {
        const snapshot = useHealthStore.getState().getHealthDataSnapshot();
        const sentFingerprint = computeSyncFingerprint(snapshot);
        clearTimeout(pushTimer);
        const outcome = await syncCloudVault({
          config: cfg,
          localState: snapshot,
          localDirty: localDirty || Boolean(opts.notifyAlways && !snapshot.preferences.showDemoBanner),
          mode,
        });

        if (!stillConnected()) return;

        if (!outcome.ok) {
          useHealthStore.getState().setCloudSyncMeta({
            cloudSyncEnabled: true,
            cloudSyncStatus: 'idle',
            cloudSyncError: outcome.message,
          });
          if (opts.notifyAlways) {
            useHealthStore.getState().showToast(outcome.message);
          }
          return;
        }

        // Neither install the stale snapshot nor acknowledge its revision. The
        // next connect must merge the latest edits with a fresh cloud read.
        const latest = useHealthStore.getState().getHealthDataSnapshot();
        if (computeSyncFingerprint(latest) !== sentFingerprint) {
          localDirty = !latest.preferences.showDemoBanner;
          queuedMerge = localDirty;
          if (!localDirty) store.setCloudSyncMeta({ cloudSyncStatus: 'idle' });
          return;
        }

        const updatedCfg = {
          ...loadCloudSyncConfig(),
          lastSyncedRev: outcome.rev,
          lastSyncedAt: outcome.updatedAt ?? new Date().toISOString(),
          lastSyncedBy: outcome.updatedBy ?? cfg.deviceName,
        };
        saveCloudSyncConfig(updatedCfg);

        if (outcome.nextState) {
          localDirty = false;
          useHealthStore.getState().applyCloudSyncedState(outcome.nextState, {
            rev: outcome.rev,
            updatedAt: updatedCfg.lastSyncedAt,
            updatedBy: updatedCfg.lastSyncedBy,
            silent: !opts.notifyOnChange && !opts.notifyAlways,
            message: outcome.message,
          });
          // The store normalizes older snapshots before releasing its remote-apply guard.
          lastFingerprint = computeSyncFingerprint(useHealthStore.getState().getHealthDataSnapshot());
        } else {
          lastFingerprint = sentFingerprint;
          if (outcome.action === 'pushed' || outcome.action === 'unchanged') {
            localDirty = false;
          }
          useHealthStore.getState().setCloudSyncMeta({
            cloudSyncEnabled: true,
            cloudSyncStatus: 'synced',
            cloudSyncRev: outcome.rev,
            cloudSyncAt: updatedCfg.lastSyncedAt,
            cloudSyncBy: updatedCfg.lastSyncedBy,
            cloudSyncError: null,
          });
          if (opts.notifyAlways) {
            useHealthStore.getState().showToast(outcome.message);
          }
        }
      } catch (err) {
        if (!stillConnected()) return;
        const en = useHealthStore.getState().preferences.locale === 'en';
        // Browsers report these two in English whatever the app's language
        const msg = isTimeout(err)
          ? en ? 'The sync server did not answer in time. It will try again.' : '同步服务器一直没有回应，过一会儿会再试。'
          : err instanceof TypeError
            ? en ? 'Could not reach the sync server. Check the connection.' : '连不上同步服务器，检查一下网络。'
            : err instanceof Error ? err.message : en ? 'Sync failed' : '云端同步失败';
        useHealthStore.getState().setCloudSyncMeta({
          cloudSyncEnabled: true,
          cloudSyncStatus: 'error',
          cloudSyncError: msg,
        });
        if (opts.notifyAlways) {
          useHealthStore.getState().showToast(`云端同步失败：${msg}`);
        }
      } finally {
        inFlight = false;
        const manual = queuedManual;
        const retry = manual || (queuedMerge && localDirty);
        queuedManual = queuedMerge = false;
        if (active && retry) void runSync('connect', { notifyAlways: manual });
      }
    };

    // Bootstrap initial sync on mount
    const initialCfg = loadCloudSyncConfig();
    if (initialCfg.enabled && initialCfg.passphrase.trim().length >= 4) {
      useHealthStore.getState().setCloudSyncMeta({
        cloudSyncEnabled: true,
        cloudSyncRev: initialCfg.lastSyncedRev,
        cloudSyncAt: initialCfg.lastSyncedAt,
        cloudSyncBy: initialCfg.lastSyncedBy,
        cloudSyncStatus: 'idle',
      });
      void runSync(initialCfg.lastSyncedRev > 0 ? 'pull' : 'connect', {
        notifyOnChange: true,
      });
    }

    // Watch local store data mutations -> debounced auto-push
    const unsubscribe = useHealthStore.subscribe((state, previous) => {
      if (previous.cloudSyncEnabled && !state.cloudSyncEnabled) {
        // A reconnect can use the same credentials. Discard replies and timers from the old connection.
        connectionId += 1;
        clearTimeout(pushTimer);
        queuedMerge = queuedManual = localDirty = false;
        return;
      }
      if (state.cloudSyncTriggerTick !== previous.cloudSyncTriggerTick) {
        void runSync('connect', { notifyAlways: true });
        return;
      }
      if (state.cloudSyncApplyingRemote) return;
      const cfg = loadCloudSyncConfig();
      if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;
      if (state.preferences.showDemoBanner) return;

      const fp = computeSyncFingerprint(state.getHealthDataSnapshot());
      if (fp === lastFingerprint) return;

      lastFingerprint = fp;
      localDirty = true;

      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(() => {
        void runSync('push');
      }, PUSH_DEBOUNCE_MS);
    });

    // Pull on window focus / visibility / network reconnect
    const handleForeground = () => {
      if (document.visibilityState === 'hidden') return;
      const cfg = loadCloudSyncConfig();
      if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;
      void runSync(localDirty ? 'push' : 'pull', { notifyOnChange: true });
    };

    window.addEventListener('focus', handleForeground);
    window.addEventListener('online', handleForeground);
    document.addEventListener('visibilitychange', handleForeground);

    // Gentle background polling while app is visible
    const pollId = setInterval(handleForeground, POLL_INTERVAL_MS);

    return () => {
      active = false;
      unsubscribe();
      clearInterval(pollId);
      if (pushTimer) clearTimeout(pushTimer);
      window.removeEventListener('focus', handleForeground);
      window.removeEventListener('online', handleForeground);
      document.removeEventListener('visibilitychange', handleForeground);
    };
  }, []);

  return null;
}
