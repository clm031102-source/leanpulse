import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  Server,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import {
  checkCloudSyncHealth,
  clearCloudSyncPassphrase,
  DEFAULT_CLOUD_SYNC_URL,
  loadCloudSyncConfig,
  saveCloudSyncConfig,
  syncCloudVault,
  type CloudSyncConfig,
} from '@/lib/cloudSync';
import { useHealthStore } from '@/store/useHealthStore';
import { Badge, Button, Card } from '@/components/ui/Primitives';

function formatSyncTime(iso: string | null): string {
  if (!iso) return '尚未同步';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

export function CloudSyncCard() {
  const [cfg, setCfg] = useState<CloudSyncConfig>(() => loadCloudSyncConfig());
  const [showPass, setShowPass] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [healthHint, setHealthHint] = useState<string | null>(null);

  const cloudSyncStatus = useHealthStore((s) => s.cloudSyncStatus);
  const cloudSyncRev = useHealthStore((s) => s.cloudSyncRev);
  const cloudSyncAt = useHealthStore((s) => s.cloudSyncAt);
  const cloudSyncBy = useHealthStore((s) => s.cloudSyncBy);
  const cloudSyncError = useHealthStore((s) => s.cloudSyncError);
  const showDemoBanner = useHealthStore((s) => s.preferences.showDemoBanner);
  const getHealthDataSnapshot = useHealthStore((s) => s.getHealthDataSnapshot);
  const applyCloudSyncedState = useHealthStore((s) => s.applyCloudSyncedState);
  const setCloudSyncMeta = useHealthStore((s) => s.setCloudSyncMeta);
  const showToast = useHealthStore((s) => s.showToast);

  const activeRev = cloudSyncRev || cfg.lastSyncedRev;
  const activeAt = cloudSyncAt || cfg.lastSyncedAt;
  const activeBy = cloudSyncBy || cfg.lastSyncedBy;

  const handleConnectAndSync = async () => {
    const cleanPass = cfg.passphrase.trim();
    if (cleanPass.length < 4) {
      showToast('请输入至少 4 位加密口令');
      return;
    }

    setBusy(true);
    setHealthHint(null);
    const nextCfg: CloudSyncConfig = {
      ...cfg,
      enabled: true,
      passphrase: cleanPass,
      serverUrl: cfg.serverUrl.trim() || DEFAULT_CLOUD_SYNC_URL,
      namespace: cfg.namespace.trim() || 'default',
    };
    saveCloudSyncConfig(nextCfg);
    setCfg(nextCfg);
    setCloudSyncMeta({
      cloudSyncEnabled: true,
      cloudSyncStatus: 'syncing',
      cloudSyncError: null,
    });

    try {
      const outcome = await syncCloudVault({
        config: nextCfg,
        localState: getHealthDataSnapshot(),
        localDirty: !showDemoBanner,
        mode: 'connect',
      });

      if (!outcome.ok) {
        setCloudSyncMeta({
          cloudSyncEnabled: true,
          cloudSyncStatus: 'idle',
          cloudSyncError: outcome.message,
        });
        showToast(outcome.message);
        return;
      }

      const syncedCfg: CloudSyncConfig = {
        ...nextCfg,
        lastSyncedRev: outcome.rev,
        lastSyncedAt: outcome.updatedAt ?? new Date().toISOString(),
        lastSyncedBy: outcome.updatedBy ?? nextCfg.deviceName,
      };
      saveCloudSyncConfig(syncedCfg);
      setCfg(syncedCfg);

      if (outcome.nextState) {
        applyCloudSyncedState(outcome.nextState, {
          rev: outcome.rev,
          updatedAt: syncedCfg.lastSyncedAt,
          updatedBy: syncedCfg.lastSyncedBy,
          silent: false,
          message: outcome.message,
        });
      } else {
        setCloudSyncMeta({
          cloudSyncEnabled: true,
          cloudSyncStatus: 'synced',
          cloudSyncRev: outcome.rev,
          cloudSyncAt: syncedCfg.lastSyncedAt,
          cloudSyncBy: syncedCfg.lastSyncedBy,
          cloudSyncError: null,
        });
        showToast(outcome.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '云端同步失败';
      setCloudSyncMeta({
        cloudSyncEnabled: true,
        cloudSyncStatus: 'error',
        cloudSyncError: msg,
      });
      showToast(`同步失败：${msg}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    const cleared = clearCloudSyncPassphrase();
    setCfg(cleared);
    setCloudSyncMeta({
      cloudSyncEnabled: false,
      cloudSyncStatus: 'off',
      cloudSyncRev: 0,
      cloudSyncAt: null,
      cloudSyncBy: null,
      cloudSyncError: null,
    });
    showToast('已关闭本机自动云同步并清除本机缓存口令（云端密文仍保留）');
  };

  const handlePing = async () => {
    setHealthHint('正在检测云端连通性...');
    const res = await checkCloudSyncHealth(cfg.serverUrl);
    if (res.ok) {
      setHealthHint('云端节点连通正常（HTTPS + AES-256-GCM 密文同步就绪）');
    } else {
      setHealthHint(`连接异常：${res.error || '无法访问云端节点'}`);
    }
  };

  const isConnected = cfg.enabled && cfg.passphrase.trim().length >= 4;

  return (
    <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.06] via-cyan-500/[0.04] to-transparent">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-emerald-500" />
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            端到端加密云同步（多端自动同步）
          </h2>
        </div>
        {isConnected ? (
          <Badge tone={cloudSyncStatus === 'error' ? 'amber' : 'emerald'}>
            {cloudSyncStatus === 'syncing'
              ? '同步中...'
              : cloudSyncStatus === 'error'
                ? '同步异常'
                : `已连接 · v${activeRev}`}
          </Badge>
        ) : (
          <Badge tone="neutral">未开启</Badge>
        )}
      </div>

      <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
        在电脑、手机、iPhone 或 AI 助手端输入<strong>同一个加密口令</strong>即可双向自动同步；本机使用{' '}
        <strong>AES-256-GCM</strong> 加密后才上传，云端仅保存密文且<strong>绝不上传 API Key</strong>。
      </p>

      {/* Passphrase input row */}
      <div className="mt-3 space-y-2.5">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <KeyRound className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-emerald-500" />
            <input
              type={showPass ? 'text' : 'password'}
              value={cfg.passphrase}
              onChange={(e) => setCfg((prev) => ({ ...prev, passphrase: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !busy) {
                  void handleConnectAndSync();
                }
              }}
              placeholder="输入你的多端加密口令（至少 4 位）"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pr-9 pl-8 text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              aria-label={showPass ? '隐藏口令' : '显示口令'}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => void handleConnectAndSync()}
            className="whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy || cloudSyncStatus === 'syncing' ? 'animate-spin' : ''}`} />
            {isConnected ? '立即双向同步' : '输入口令并开启同步'}
          </Button>
        </div>

        {/* Status telemetry bar */}
        <div className="lp-surface-2 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-[var(--text-secondary)]">
            {isConnected ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span>
                  版本 <strong className="tabular-nums text-[var(--text-primary)]">v{activeRev}</strong> · 最近同步{' '}
                  <strong className="tabular-nums text-[var(--text-primary)]">{formatSyncTime(activeAt)}</strong>
                  {activeBy ? `（来自 ${activeBy}）` : ''}
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-cyan-500" />
                <span>新设备输入口令会自动拉取真实档案，不会用示范数据覆盖云端</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePing()}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-cyan-500 hover:underline"
            >
              <Wifi className="h-3 w-3" />
              测速
            </button>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="cursor-pointer text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {showAdvanced ? '收起高级设置' : '高级设置'}
            </button>
          </div>
        </div>

        {cloudSyncError && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-600 dark:text-amber-300">
            {cloudSyncError}
          </div>
        )}

        {healthHint && (
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 px-3 py-1.5 text-[11px] text-cyan-600 dark:text-cyan-300">
            {healthHint}
          </div>
        )}

        {/* Controls row when connected */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={cfg.rememberPassphrase}
              onChange={(e) => {
                const updated = { ...cfg, rememberPassphrase: e.target.checked };
                setCfg(updated);
                saveCloudSyncConfig(updated);
              }}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            本机记住口令（打开即自动同步）
          </label>
          {isConnected && (
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-rose-500 hover:underline"
            >
              <CloudOff className="h-3 w-3" />
              暂停同步并清除本机口令
            </button>
          )}
        </div>

        {/* Collapsible Advanced Settings */}
        {showAdvanced && (
          <div className="lp-surface-2 space-y-2.5 rounded-xl p-3 text-xs">
            <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
              <Server className="h-3.5 w-3.5 text-cyan-500" />
              同步节点与设备标识
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">云端同步服务器</label>
                <input
                  value={cfg.serverUrl}
                  onChange={(e) => setCfg((prev) => ({ ...prev, serverUrl: e.target.value }))}
                  placeholder={DEFAULT_CLOUD_SYNC_URL}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">本机设备名称</label>
                <input
                  value={cfg.deviceName}
                  onChange={(e) => setCfg((prev) => ({ ...prev, deviceName: e.target.value }))}
                  placeholder="Windows 桌面端 / iPhone"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <p className="text-[10px] text-[var(--text-muted)]">
              安全建议：服务端已启用防爆破限流 + PBKDF2 15 万次迭代 + AES-256-GCM 密文存储；建议使用 6 位以上字母数字组合以获得更高强度。
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
