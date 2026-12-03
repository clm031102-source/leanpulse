import { useEffect, useRef } from 'react';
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
  const manualTick = useHealthStore((s) => s.cloudSyncTriggerTick);
  const inFlightRef = useRef(false);
  const queuedPushRef = useRef(false);
  const localDirtyRef = useRef(false);
  const lastFingerprintRef = useRef<string>('');
  const pushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;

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

      if (inFlightRef.current) {
        if (mode === 'push') queuedPushRef.current = true;
        return;
      }

      inFlightRef.current = true;
      store.setCloudSyncMeta({
        cloudSyncEnabled: true,
        cloudSyncStatus: 'syncing',
        cloudSyncError: null,
      });

      try {
        const snapshot = useHealthStore.getState().getHealthDataSnapshot();
        const outcome = await syncCloudVault({
          config: cfg,
          localState: snapshot,
          localDirty: localDirtyRef.current,
          mode,
        });

        if (!active) return;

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

        const updatedCfg = {
          ...cfg,
          lastSyncedRev: outcome.rev,
          lastSyncedAt: outcome.updatedAt ?? new Date().toISOString(),
          lastSyncedBy: outcome.updatedBy ?? cfg.deviceName,
        };
        saveCloudSyncConfig(updatedCfg);

        if (outcome.nextState) {
          lastFingerprintRef.current = computeSyncFingerprint(outcome.nextState);
          localDirtyRef.current = false;
          useHealthStore.getState().applyCloudSyncedState(outcome.nextState, {
            rev: outcome.rev,
            updatedAt: updatedCfg.lastSyncedAt,
            updatedBy: updatedCfg.lastSyncedBy,
            silent: !opts.notifyOnChange && !opts.notifyAlways,
            message: outcome.message,
          });
        } else {
          lastFingerprintRef.current = computeSyncFingerprint(
            useHealthStore.getState().getHealthDataSnapshot(),
          );
          if (outcome.action === 'pushed' || outcome.action === 'unchanged') {
            localDirtyRef.current = false;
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
        if (!active) return;
        const msg = err instanceof Error ? err.message : '云端同步失败';
        useHealthStore.getState().setCloudSyncMeta({
          cloudSyncEnabled: true,
          cloudSyncStatus: 'error',
          cloudSyncError: msg,
        });
        if (opts.notifyAlways) {
          useHealthStore.getState().showToast(`云端同步失败：${msg}`);
        }
      } finally {
        inFlightRef.current = false;
        if (active && queuedPushRef.current) {
          queuedPushRef.current = false;
          void runSync('push');
        }
      }
    };

    // Bootstrap baseline fingerprint & initial sync on mount
    const initSnapshot = useHealthStore.getState().getHealthDataSnapshot();
    lastFingerprintRef.current = computeSyncFingerprint(initSnapshot);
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
    const unsubscribe = useHealthStore.subscribe((state) => {
      if (state.cloudSyncApplyingRemote) return;
      const cfg = loadCloudSyncConfig();
      if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;
      if (state.preferences.showDemoBanner) return;

      const fp = computeSyncFingerprint(state.getHealthDataSnapshot());
      if (fp === lastFingerprintRef.current) return;

      lastFingerprintRef.current = fp;
      localDirtyRef.current = true;

      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      pushTimerRef.current = setTimeout(() => {
        void runSync('push');
      }, PUSH_DEBOUNCE_MS);
    });

    // Pull on window focus / visibility / network reconnect
    const handleForeground = () => {
      if (document.visibilityState === 'hidden') return;
      const cfg = loadCloudSyncConfig();
      if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;
      void runSync(localDirtyRef.current ? 'push' : 'pull', { notifyOnChange: true });
    };

    window.addEventListener('focus', handleForeground);
    window.addEventListener('online', handleForeground);
    document.addEventListener('visibilitychange', handleForeground);

    // Gentle background polling while app is visible
    const pollId = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const cfg = loadCloudSyncConfig();
      if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;
      void runSync(localDirtyRef.current ? 'push' : 'pull', { notifyOnChange: true });
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      unsubscribe();
      clearInterval(pollId);
      if (pushTimerRef.current) clearTimeout(pushTimerRef.current);
      window.removeEventListener('focus', handleForeground);
      window.removeEventListener('online', handleForeground);
      document.removeEventListener('visibilitychange', handleForeground);
    };
  }, []);

  // Manual sync trigger from UI buttons
  useEffect(() => {
    if (manualTick === 0) return;
    const cfg = loadCloudSyncConfig();
    if (!cfg.enabled || cfg.passphrase.trim().length < 4) return;

    let cancelled = false;
    const runManual = async () => {
      const store = useHealthStore.getState();
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      store.setCloudSyncMeta({
        cloudSyncEnabled: true,
        cloudSyncStatus: 'syncing',
        cloudSyncError: null,
      });
      try {
        const snapshot = store.getHealthDataSnapshot();
        const outcome = await syncCloudVault({
          config: cfg,
          localState: snapshot,
          localDirty: true,
          mode: 'connect',
        });
        if (cancelled) return;
        if (!outcome.ok) {
          useHealthStore.getState().setCloudSyncMeta({
            cloudSyncStatus: 'idle',
            cloudSyncError: outcome.message,
          });
          useHealthStore.getState().showToast(outcome.message);
          return;
        }
        const nextCfg = {
          ...cfg,
          lastSyncedRev: outcome.rev,
          lastSyncedAt: outcome.updatedAt ?? new Date().toISOString(),
          lastSyncedBy: outcome.updatedBy ?? cfg.deviceName,
        };
        saveCloudSyncConfig(nextCfg);
        if (outcome.nextState) {
          lastFingerprintRef.current = computeSyncFingerprint(outcome.nextState);
          localDirtyRef.current = false;
          useHealthStore.getState().applyCloudSyncedState(outcome.nextState, {
            rev: outcome.rev,
            updatedAt: nextCfg.lastSyncedAt,
            updatedBy: nextCfg.lastSyncedBy,
            silent: false,
            message: outcome.message,
          });
        } else {
          lastFingerprintRef.current = computeSyncFingerprint(
            useHealthStore.getState().getHealthDataSnapshot(),
          );
          localDirtyRef.current = false;
          useHealthStore.getState().setCloudSyncMeta({
            cloudSyncEnabled: true,
            cloudSyncStatus: 'synced',
            cloudSyncRev: outcome.rev,
            cloudSyncAt: nextCfg.lastSyncedAt,
            cloudSyncBy: nextCfg.lastSyncedBy,
            cloudSyncError: null,
          });
          useHealthStore.getState().showToast(outcome.message);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '云端同步失败';
        useHealthStore.getState().setCloudSyncMeta({
          cloudSyncStatus: 'error',
          cloudSyncError: msg,
        });
        useHealthStore.getState().showToast(`云端同步失败：${msg}`);
      } finally {
        inFlightRef.current = false;
      }
    };
    void runManual();
    return () => {
      cancelled = true;
    };
  }, [manualTick]);

  return null;
}
