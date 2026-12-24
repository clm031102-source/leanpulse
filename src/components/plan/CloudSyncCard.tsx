import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import {
  checkCloudSyncHealth,
  DEFAULT_CLOUD_SYNC_URL,
  loadCloudSyncConfig,
  saveCloudSyncConfig,
  normalizeServerUrl,
  type CloudSyncConfig,
} from '@/lib/cloudSync';
import { useHealthStore } from '@/store/useHealthStore';
import { Badge, Button, Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { clockName, formatTime, parseIsoDate, toLocalIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { stopCloudSync } from '@/lib/stopSync';

function formatSyncTime(iso: string | null, locale: 'zh' | 'en'): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const day = parseIsoDate(toLocalIsoDate(new Date(ms))).toLocaleDateString(locale === 'en' ? 'en-US' : 'zh-CN', { timeZone: 'UTC', month: 'short', day: 'numeric' });
  const name = clockName(locale);
  return `${day} ${formatTime(ms)}${name ? tr(locale, `（${name}）`, ` (${name})`) : ''}`;
}

/** 12 random characters (about 59 bits), leaving out the ones people mix up: 0 o 1 l i */
function makePassphrase(): string {
  const letters = '23456789abcdefghjkmnpqrstuvwxyz';
  const pick = Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => letters[n % letters.length]);
  return [0, 4, 8].map((i) => pick.slice(i, i + 4).join('')).join('-');
}

export function CloudSyncCard() {
  const locale = useLocale();
  const [cfg, setCfg] = useState<CloudSyncConfig>(() => loadCloudSyncConfig());
  const [showPass, setShowPass] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [healthHint, setHealthHint] = useState<string | null>(null);

  const cloudSyncEnabled = useHealthStore((s) => s.cloudSyncEnabled);
  const cloudSyncStatus = useHealthStore((s) => s.cloudSyncStatus);
  const cloudSyncAt = useHealthStore((s) => s.cloudSyncAt);
  const cloudSyncBy = useHealthStore((s) => s.cloudSyncBy);
  const cloudSyncError = useHealthStore((s) => s.cloudSyncError);
  const triggerCloudSyncNow = useHealthStore((s) => s.triggerCloudSyncNow);
  const setCloudSyncMeta = useHealthStore((s) => s.setCloudSyncMeta);
  const showToast = useHealthStore((s) => s.showToast);

  const activeAt = cloudSyncAt || cfg.lastSyncedAt;
  const activeBy = cloudSyncBy || cfg.lastSyncedBy;
  const storageError = tr(locale, '本机未能保存同步配置，请检查存储权限后重试', 'Could not save sync settings. Check storage permissions and try again.');

  // Clearing the records elsewhere on this page stops the sync as well
  useEffect(() => {
    if (!cloudSyncEnabled) setCfg((prev) => (prev.enabled ? loadCloudSyncConfig() : prev));
  }, [cloudSyncEnabled]);

  const handleConnectAndSync = () => {
    const cleanPass = cfg.passphrase.trim();
    if (cleanPass.length < 4) {
      showToast(tr(locale, '请输入至少 4 位加密口令', 'Enter a passphrase of at least 4 characters'));
      return;
    }

    setHealthHint(null);
    const current = loadCloudSyncConfig();
    const serverUrl = normalizeServerUrl(cfg.serverUrl);
    const namespace = cfg.namespace.trim() || 'default';
    const sameVault = current.serverUrl === serverUrl && current.passphrase === cleanPass &&
      current.namespace === namespace;
    const nextCfg: CloudSyncConfig = {
      ...cfg,
      enabled: true,
      passphrase: cleanPass,
      serverUrl,
      lastSyncedRev: sameVault ? current.lastSyncedRev : 0,
      lastSyncedAt: sameVault ? current.lastSyncedAt : null,
      lastSyncedBy: sameVault ? current.lastSyncedBy : null,
      namespace,
    };
    saveCloudSyncConfig(nextCfg);
    const persisted = loadCloudSyncConfig();
    if (!persisted.enabled || persisted.serverUrl !== serverUrl || persisted.passphrase !== cleanPass ||
        persisted.namespace !== namespace || persisted.rememberPassphrase !== cfg.rememberPassphrase ||
        (cfg.deviceName.trim() && persisted.deviceName !== cfg.deviceName.trim())) {
      showToast(storageError);
      return;
    }
    setCfg(persisted);
    if (!sameVault) setCloudSyncMeta({ cloudSyncRev: 0, cloudSyncAt: null, cloudSyncBy: null });
    // Use the same serialized, edit-aware sync as the header and background jobs.
    triggerCloudSyncNow();
  };

  const handleDisconnect = () => {
    if (!stopCloudSync()) {
      showToast(storageError);
      return;
    }
    setCfg(loadCloudSyncConfig());
    showToast(tr(locale, '停了。云端那份加密数据还在，填回口令就能继续', 'Stopped. The encrypted copy is still there'));
  };

  const handlePing = async () => {
    setHealthHint(tr(locale, '正在测试', 'Testing'));
    const res = await checkCloudSyncHealth(cfg.serverUrl);
    if (res.ok) {
      setHealthHint(tr(locale, '连得上', 'Connected fine'));
    } else {
      setHealthHint(tr(locale, `连不上：${res.error || '服务器没回应'}`, `Could not connect: ${res.error || 'no answer'}`));
    }
  };

  const isConnected = cfg.enabled && cfg.passphrase.trim().length >= 4;

  const syncing = cloudSyncStatus === 'syncing';
  const weak = cfg.passphrase.length >= 4 && cfg.passphrase.length < 8;

  return (
    <Card className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <PanelTitle zh="多设备同步" en="Sync devices" />
        <Badge tone={!isConnected ? 'neutral' : cloudSyncStatus === 'error' ? 'amber' : 'emerald'}>
          {!isConnected
            ? tr(locale, '没开', 'Off')
            : syncing
              ? tr(locale, '同步中', 'Syncing')
              : cloudSyncStatus === 'error'
                ? tr(locale, '没同步上', 'Failed')
                : tr(locale, '开着', 'On')}
        </Badge>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
        {tr(
          locale,
          '几台设备填同一个口令，记录就会保持一致。数据先在你的设备上加密再上传，服务器上只有密文，AI 的 Key 不会上传。',
          'Use the same passphrase on each device. Records are encrypted here before upload, and your AI key never leaves this device.',
        )}
      </p>

      <div className="mt-4 flex flex-wrap items-stretch gap-2">
        <span className="lp-field flex h-11 min-w-0 flex-1 basis-52 items-center rounded-xl border border-line-2 bg-canvas focus-within:border-ink">
          <input
            type={showPass ? 'text' : 'password'}
            value={cfg.passphrase}
            onChange={(e) => setCfg((prev) => ({ ...prev, passphrase: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && !syncing && handleConnectAndSync()}
            placeholder={tr(locale, '同步口令', 'Passphrase')}
            aria-label={tr(locale, '同步口令', 'Sync passphrase')}
            className="lp-inline h-full w-full min-w-0 bg-transparent pl-3.5 text-base text-ink outline-none placeholder:text-ink-3"
          />
          <button type="button" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? tr(locale, '隐藏口令', 'Hide') : tr(locale, '显示口令', 'Show')} className="shrink-0 cursor-pointer p-3 text-ink-3 hover:text-ink">
            {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </span>
        <Button className="h-11" disabled={syncing || cfg.passphrase.trim().length < 4} onClick={handleConnectAndSync}>
          {isConnected ? tr(locale, '现在同步', 'Sync now') : tr(locale, '开启同步', 'Turn on')}
        </Button>
      </div>
      <p className={weak ? 'mt-2 text-xs leading-relaxed text-brine-t' : 'mt-2 text-xs leading-relaxed text-ink-3'}>
        {weak
          ? tr(locale, '这个口令太短，容易被猜中。用 8 位以上，字母数字混着来，别用生日。', 'Short passphrases are easy to guess. Use 8 or more letters and numbers.')
          : isConnected && activeAt
            ? tr(locale, `上次同步 ${formatSyncTime(activeAt, locale)}${activeBy ? `，来自${activeBy}` : ''}`, `Last synced ${formatSyncTime(activeAt, locale)}${activeBy ? ` from ${activeBy}` : ''}`)
            : tr(locale, '口令只有你知道，忘了就解不开云端那份。新设备填上就能取回记录。', 'Only you know it, and it cannot be recovered. Enter it on a new device to get your records.')}
        {!isConnected && !cfg.passphrase && (
          <button
            type="button"
            onClick={() => {
              setCfg((prev) => ({ ...prev, passphrase: makePassphrase() }));
              setShowPass(true);
            }}
            className="ml-1 cursor-pointer text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink"
          >
            {tr(locale, '帮我想一个', 'Make one for me')}
          </button>
        )}
      </p>

      {cloudSyncError && <p className="mt-3 rounded-2xl bg-brine/16 px-4 py-3 text-sm text-brine-t">{cloudSyncError}</p>}

      <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
        <input
          type="checkbox"
          checked={cfg.rememberPassphrase}
          onChange={(e) => {
            // Pending form edits must not switch vaults or roll back a background sync's revision.
            const rememberPassphrase = e.target.checked;
            const current = loadCloudSyncConfig();
            saveCloudSyncConfig({ ...current, rememberPassphrase });
            const saved = loadCloudSyncConfig();
            if (saved.rememberPassphrase !== rememberPassphrase || saved.passphrase !== current.passphrase) {
              showToast(storageError);
              return;
            }
            setCfg((prev) => ({ ...prev, rememberPassphrase }));
          }}
        />
        {tr(locale, '记住口令，打开就自动同步', 'Remember it and sync on open')}
      </label>

      <div className="-ml-3.5 mt-3 flex flex-wrap">
        <Button size="sm" variant="ghost" aria-expanded={showAdvanced} onClick={() => setShowAdvanced((v) => !v)}>
          {showAdvanced ? tr(locale, '收起', 'Less') : tr(locale, '服务器和设备名', 'Server and device name')}
        </Button>
        {isConnected && (
          <Button size="sm" variant="ghost" className="text-chili-t hover:text-chili-t" onClick={handleDisconnect}>
            {tr(locale, '停止同步，忘掉口令', 'Stop and forget it')}
          </Button>
        )}
      </div>

      {showAdvanced && (
        <div className="fade-in mt-3 grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <label className="block text-xs text-ink-2">
            {tr(locale, '同步服务器', 'Sync server')}
            <input value={cfg.serverUrl} onChange={(e) => setCfg((prev) => ({ ...prev, serverUrl: e.target.value }))} placeholder={DEFAULT_CLOUD_SYNC_URL} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-sm" />
          </label>
          <label className="block text-xs text-ink-2">
            {tr(locale, '这台设备叫什么', 'This device')}
            <input value={cfg.deviceName} onChange={(e) => setCfg((prev) => ({ ...prev, deviceName: e.target.value }))} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-sm" />
          </label>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button size="sm" variant="subtle" onClick={() => void handlePing()}>{tr(locale, '测试一下', 'Test')}</Button>
            {healthHint && <span className="text-sm text-ink-2">{healthHint}</span>}
          </div>
        </div>
      )}
    </Card>
  );
}
