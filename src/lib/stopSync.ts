import { clearCloudSyncPassphrase, loadCloudSyncConfig } from '@/lib/cloudSync';
import { useHealthStore } from '@/store/useHealthStore';

/** Stops syncing on this device and forgets the passphrase. The encrypted cloud copy stays. */
export function stopCloudSync(): boolean {
  clearCloudSyncPassphrase();
  const cleared = loadCloudSyncConfig();
  if (cleared.enabled || cleared.passphrase) return false;
  useHealthStore.getState().setCloudSyncMeta({
    cloudSyncEnabled: false,
    cloudSyncStatus: 'off',
    cloudSyncRev: 0,
    cloudSyncAt: null,
    cloudSyncBy: null,
    cloudSyncError: null,
  });
  return true;
}
