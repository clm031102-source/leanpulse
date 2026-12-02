import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Loader2,
  QrCode,
  RefreshCw,
  Share,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';
import {
  APP_VERSION,
  GITHUB_RELEASES_PAGE,
  LIVE_PWA_URL,
  applyPwaReloadUpdate,
  checkForAppUpdate,
  detectRuntimePlatform,
  getPlatformLabelZh,
  openExternalLink,
  type UpdateCheckResult,
} from '@/lib/appUpdater';

const FALLBACK_EXE_URL = `${GITHUB_RELEASES_PAGE}`;
const FALLBACK_APK_URL = `${GITHUB_RELEASES_PAGE}`;
const FALLBACK_IPA_URL = `${GITHUB_RELEASES_PAGE}`;

export function IphoneAppGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const showToast = useHealthStore((s) => s.showToast);
  const platform = detectRuntimePlatform();

  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [pwaQrDataUrl, setPwaQrDataUrl] = useState<string | null>(null);
  const [apkQrDataUrl, setApkQrDataUrl] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'android' | 'windows' | 'iphone'>(() => {
    if (platform === 'android-apk') return 'android';
    if (platform === 'windows-exe') return 'windows';
    if (platform === 'ios-ipa' || platform === 'ios-pwa') return 'iphone';
    return 'android';
  });

  const runUpdateCheck = async (silent = false) => {
    setChecking(true);
    const res = await checkForAppUpdate(APP_VERSION);
    setUpdateInfo(res);
    setChecking(false);
    if (!silent) {
      if (!res.ok) {
        showToast(res.error || '检查更新失败');
      } else if (res.hasUpdate) {
        showToast(`发现新版本 v${res.latestVersion}，可立即下载升级！`);
      } else {
        showToast(`当前已是最新版本 v${APP_VERSION}`);
      }
    }
  };

  useEffect(() => {
    if (!open) return;
    void runUpdateCheck(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const apkUrl = updateInfo?.assets.androidApkUrl || FALLBACK_APK_URL;
  const exeUrl = updateInfo?.assets.windowsExeUrl || FALLBACK_EXE_URL;
  const ipaUrl = updateInfo?.assets.iosIpaUrl || FALLBACK_IPA_URL;

  useEffect(() => {
    if (!open) return;
    let active = true;
    import('qrcode')
      .then(async (QRCode) => {
        const [pwaUrl, androidUrl] = await Promise.all([
          QRCode.toDataURL(LIVE_PWA_URL, {
            width: 220,
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' },
          }),
          QRCode.toDataURL(apkUrl, {
            width: 220,
            margin: 2,
            color: { dark: '#0f172a', light: '#ffffff' },
          }),
        ]);
        if (active) {
          setPwaQrDataUrl(pwaUrl);
          setApkQrDataUrl(androidUrl);
        }
      })
      .catch(() => {
        // ignore QR generation errors
      });
    return () => {
      active = false;
    };
  }, [open, apkUrl]);

  const handleCopyUrl = async (url: string, label: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(`已复制${label}，可直接粘贴到手机打开`);
    } catch {
      showToast(`请手动复制：${url}`);
    }
  };

  const handlePrimaryUpdateAction = async () => {
    if (platform === 'windows-exe') {
      openExternalLink(exeUrl);
      return;
    }
    if (platform === 'android-apk') {
      openExternalLink(apkUrl);
      return;
    }
    if (platform === 'ios-ipa') {
      openExternalLink(ipaUrl);
      return;
    }
    showToast('正在拉取最新版缓存并刷新...');
    await applyPwaReloadUpdate();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="多端安装包 (.exe / .apk / iPhone) & 端内更新"
      subtitle="Windows 桌面端、安卓手机端、iPhone 手机端三端齐全 · 所有数据纯本机保存，支持 App 内一键检查更新"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {/* Top In-App Update Checker Card */}
        <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 via-cyan-500/6 to-transparent p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <RefreshCw
                className={`h-4 w-4 text-emerald-500 ${checking ? 'animate-spin' : ''}`}
              />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                端内版本检查中心
              </span>
              <Badge tone="cyan">当前 v{APP_VERSION}</Badge>
              <Badge tone="neutral">{getPlatformLabelZh(platform)}</Badge>
            </div>
            <Button
              size="sm"
              variant="subtle"
              disabled={checking}
              onClick={() => void runUpdateCheck(false)}
            >
              {checking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              立即检查更新
            </Button>
          </div>

          <div className="mt-3 rounded-xl bg-[var(--bg-surface)]/85 p-3">
            {checking && !updateInfo ? (
              <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                正在连接 GitHub Releases 检测最新版本...
              </div>
            ) : updateInfo?.ok ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {updateInfo.hasUpdate ? (
                      <>
                        <Sparkles className="h-4 w-4 text-amber-500" />
                        <span className="font-bold text-amber-500">
                          发现新版本 v{updateInfo.latestVersion}！
                        </span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        <span className="font-semibold text-emerald-500">
                          当前已是最新版本（线上最新 v{updateInfo.latestVersion}）
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {updateInfo.hasUpdate && (
                      <Button size="sm" onClick={() => void handlePrimaryUpdateAction()}>
                        <Download className="h-3.5 w-3.5" />
                        {platform === 'windows-exe'
                          ? '下载新版 .exe'
                          : platform === 'android-apk'
                            ? '下载新版 .apk 覆盖升级'
                            : platform === 'ios-ipa'
                              ? '下载新版 .ipa'
                              : '立即刷新升级'}
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => openExternalLink(updateInfo.releaseUrl)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      更新日志
                    </button>
                  </div>
                </div>
                {updateInfo.releaseNotes && (
                  <p className="line-clamp-3 whitespace-pre-line text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {updateInfo.releaseNotes}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--text-secondary)]">
                <span>{updateInfo?.error || '点击右上角「立即检查更新」获取最新安装包链接'}</span>
                <button
                  type="button"
                  onClick={() => openExternalLink(GITHUB_RELEASES_PAGE)}
                  className="inline-flex cursor-pointer items-center gap-1 text-cyan-500 hover:underline"
                >
                  打开 Releases 页面 <ExternalLink className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Platform Selector Tabs */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('android')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              activeTab === 'android'
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            安卓 .apk
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('windows')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              activeTab === 'windows'
                ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
            }`}
          >
            <Laptop className="h-3.5 w-3.5" />
            Windows .exe
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('iphone')}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              activeTab === 'iphone'
                ? 'border-violet-500 bg-violet-500/15 text-violet-400'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            iPhone / .ipa
          </button>
        </div>

        {/* Android .apk Panel */}
        {activeTab === 'android' && (
          <div className="lp-surface-2 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-emerald-500" />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  Android 安卓原生安装包 (.apk)
                </span>
              </div>
              <Badge tone="emerald">
                固定签名 · 支持覆盖升级不丢数据
                {updateInfo?.assets.androidApkSizeMb ? ` · ${updateInfo.assets.androidApkSizeMb}` : ''}
              </Badge>
            </div>

            <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className="flex shrink-0 flex-col items-center rounded-2xl bg-white p-2.5 shadow-lg">
                {apkQrDataUrl ? (
                  <img
                    src={apkQrDataUrl}
                    alt="LeanPulse Android APK 下载二维码"
                    className="h-32 w-32 rounded-lg"
                  />
                ) : (
                  <div className="flex h-32 w-32 items-center justify-center text-slate-400">
                    <QrCode className="h-10 w-10" />
                  </div>
                )}
                <span className="mt-1 text-[10px] font-semibold text-slate-700">
                  安卓扫码直下 .apk
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-2.5">
                <p className="leading-relaxed text-[var(--text-secondary)]">
                  采用固定发布密钥签名的 Capacitor 原生壳，内置相机、相册多选与本机离线数据库，安装后可在 App 内直接点「检查更新」覆盖升级，<strong>历史减脂记录与设置完全保留</strong>。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={() => openExternalLink(apkUrl)}>
                    <Download className="h-3.5 w-3.5" />
                    下载 LeanPulse-Android.apk
                  </Button>
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => void handleCopyUrl(apkUrl, '安卓 .apk 下载链接')}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    复制下载链接
                  </Button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  提示：如安卓提示“未知来源应用”，点击“允许本次安装”即可；所有代码公开在 GitHub 由云端官方流水线自动编译，可公开审计。
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Windows .exe Panel */}
        {activeTab === 'windows' && (
          <div className="lp-surface-2 space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Laptop className="h-4 w-4 text-cyan-500" />
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  Windows 桌面便携版 (.exe)
                </span>
              </div>
              <Badge tone="cyan">
                双击即开 · 免安装 · 数据存本机磁盘
                {updateInfo?.assets.windowsExeSizeMb ? ` · ${updateInfo.assets.windowsExeSizeMb}` : ''}
              </Badge>
            </div>
            <p className="leading-relaxed text-[var(--text-secondary)]">
              基于安全沙箱隔离（<code className="rounded bg-slate-500/15 px-1">contextIsolation + sandbox</code>）打包的独立桌面客户端，支持直接 <code className="rounded bg-slate-500/15 px-1">Ctrl+V</code> 粘贴微信/外卖/体脂秤截图给 DeepSeek 自动填表，软件内可随时一键检查更新。
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => openExternalLink(exeUrl)}>
                <Download className="h-3.5 w-3.5" />
                下载 LeanPulse-Windows-Portable.exe
              </Button>
              <Button
                size="sm"
                variant="subtle"
                onClick={() => openExternalLink(GITHUB_RELEASES_PAGE)}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                查看全部安装包
              </Button>
            </div>
          </div>
        )}

        {/* iPhone Panel */}
        {activeTab === 'iphone' && (
          <div className="space-y-3">
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  方式一：iPhone 相机扫码 · 15 秒装好桌面 App（最推荐）
                </span>
                <Badge tone="emerald">免费 · 永久不掉签 · 自动同步</Badge>
              </div>
              <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                <div className="flex shrink-0 flex-col items-center rounded-2xl bg-white p-2.5 shadow-lg">
                  {pwaQrDataUrl ? (
                    <img
                      src={pwaQrDataUrl}
                      alt="LeanPulse iPhone 安装二维码"
                      className="h-32 w-32 rounded-lg"
                    />
                  ) : (
                    <div className="flex h-32 w-32 items-center justify-center text-slate-400">
                      <QrCode className="h-10 w-10" />
                    </div>
                  )}
                  <span className="mt-1 text-[10px] font-semibold text-slate-700">
                    iPhone 相机扫码直达
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-[var(--text-primary)]">
                    1. 相机扫码用 <strong>Safari</strong> 打开 → 点底部中间{' '}
                    <Share className="mx-0.5 inline h-3.5 w-3.5 text-cyan-500" />{' '}
                    <strong>「分享」→「添加到主屏幕」</strong>。
                  </p>
                  <p className="text-[var(--text-secondary)]">
                    2. 以后在桌面打开即可全屏使用，底部切到「AI助手」填入 DeepSeek Key 即可多选相册拍照记餐。
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      onClick={() => void handleCopyUrl(LIVE_PWA_URL, 'iPhone 在线版链接')}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      复制链接发微信
                    </Button>
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() => openExternalLink(ipaUrl)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      下载原生 .ipa
                      {updateInfo?.assets.iosIpaSizeMb ? ` (${updateInfo.assets.iosIpaSizeMb})` : ''}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Local-Only Security Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            三端数据均纯本机存储（无云端），可用「科学方案 → AES-256 加密备份」安全跨设备同步。
          </span>
          <Button variant="ghost" size="sm" onClick={onClose}>
            知道了
          </Button>
        </div>
      </div>
    </Modal>
  );
}
