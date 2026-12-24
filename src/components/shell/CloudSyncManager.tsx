import { useEffect } from 'react';
import type { HealthDataState } from '@/types/health';
import {
  hasUnsentRecords,
  loadCloudSyncConfig,
  saveCloudSyncConfig,
  syncCloudVault,
} from '@/lib/cloudSync';
import { say } from '@/lib/say';
import { useHealthStore } from '@/store/useHealthStore';

const PUSH_DEBOUNCE_MS = 1800;
const POLL_INTERVAL_MS = 45_000;
/** The window that made a change uploads it. Another one steps in only if that never happens. */
const OTHER_WINDOW_GRACE_MS = 10_000;

/** Asked of the saved settings each time, so an edit made just before closing is not forgotten */
const unsent = () => hasUnsentRecords(loadCloudSyncConfig(), useHealthStore.getState());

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
 * - Debounces local health data edits (1.8s) and pushes E2EE snapshots automatically,
 *   at once when the app goes to the background, and on the next start if it was closed first.
 * - Automatically handles 409 conflicts via smart union merge + retry.
 */
export function CloudSyncManager() {
  useEffect(() => {
    let active = true;
    let connectionId = 0;
    let inFlight = false;
    let queuedMerge = false;
    let queuedManual = false;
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
          cloudSyncError: say('当前处于离线状态，联网后自动同步', 'You are offline. This will sync when you are back'),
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
          localDirty: hasUnsentRecords(cfg, snapshot) || Boolean(opts.notifyAlways && !snapshot.preferences.showDemoBanner),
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
          queuedMerge = !latest.preferences.showDemoBanner;
          if (!queuedMerge) store.setCloudSyncMeta({ cloudSyncStatus: 'idle' });
          return;
        }

        const updatedCfg = {
          ...loadCloudSyncConfig(),
          lastSyncedRev: outcome.rev,
          lastSyncedAt: outcome.updatedAt ?? new Date().toISOString(),
          lastSyncedBy: outcome.updatedBy ?? cfg.deviceName,
          syncedUpdatedAt: outcome.nextState ? outcome.nextState.updatedAt : snapshot.updatedAt,
        };

        if (outcome.nextState) {
          // Records first, then the note that they are synced. The other way round, closing
          // the app in between would leave the note without the records.
          useHealthStore.getState().applyCloudSyncedState(outcome.nextState, {
            rev: outcome.rev,
            updatedAt: updatedCfg.lastSyncedAt,
            updatedBy: updatedCfg.lastSyncedBy,
            silent: !opts.notifyOnChange && !opts.notifyAlways,
            message: outcome.message,
          });
          // The store normalizes older snapshots before releasing its remote-apply guard.
          lastFingerprint = computeSyncFingerprint(useHealthStore.getState().getHealthDataSnapshot());
          saveCloudSyncConfig({ ...updatedCfg, syncedUpdatedAt: useHealthStore.getState().updatedAt });
        } else {
          lastFingerprint = sentFingerprint;
          saveCloudSyncConfig(updatedCfg);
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
        const msg = err instanceof Error ? err.message : say('没连上同步服务器', 'Could not reach the sync server');
        useHealthStore.getState().setCloudSyncMeta({
          cloudSyncEnabled: true,
          cloudSyncStatus: 'error',
          cloudSyncError: msg,
        });
        if (opts.notifyAlways) {
          useHealthStore.getState().showToast(say(`没同步上：${msg}`, `Sync failed: ${msg}`));
        }
      } finally {
        inFlight = false;
        const manual = queuedManual;
        const retry = manual || (queuedMerge && unsent());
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
        queuedMerge = queuedManual = false;
        return;
      }
      if (state.adoptedTick !== previous.adoptedTick) {
        lastFingerprint = computeSyncFingerprint(state.getHealthDataSnapshot());
        clearTimeout(pushTimer);
        if (unsent()) {
          pushTimer = setTimeout(() => {
            if (unsent()) void runSync('push');
          }, OTHER_WINDOW_GRACE_MS);
        }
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

      if (pushTimer) clearTimeout(pushTimer);
      pushTimer = setTimeout(() => {
        void runSync('push');
      }, PUSH_DEBOUNCE_MS);
    });

    // Pull on window focus / visibility / network reconnect
    const handleForeground = () => {
      const cfg = loadCloudSyncConfig();
      if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;
      const waiting = unsent();
      // Leaving the app: send what the timer was still holding back
      if (document.visibilityState === 'hidden' && !waiting) return;
      void runSync(waiting ? 'push' : 'pull', { notifyOnChange: true });
    };

    window.addEventListener('focus', handleForeground);
    window.addEventListener('online', handleForeground);
    document.addEventListener('visibilitychange', handleForeground);

    // Gentle background polling while app is visible
    const pollId = setInterval(() => {
      if (document.visibilityState !== 'hidden') handleForeground();
    }, POLL_INTERVAL_MS);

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
