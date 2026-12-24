import { useEffect, useState } from 'react';
import { Loader2, Share } from 'lucide-react';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { tr } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';
import {
  APP_VERSION,
  GITHUB_RELEASES_PAGE,
  LIVE_PWA_URL,
  applyPwaReloadUpdate,
  checkForAppUpdate,
  detectRuntimePlatform,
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
  const locale = useLocale();
  const showToast = useHealthStore((s) => s.showToast);
  const setNewsOpen = useHealthStore((s) => s.setNewsOpen);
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
        showToast(tr(locale, '没连上 GitHub，过一会儿再试', 'Could not reach GitHub. Try again later'));
      } else if (res.hasUpdate) {
        showToast(tr(locale, `有新版本 ${res.latestVersion}`, `Version ${res.latestVersion} is out`));
      } else {
        showToast(tr(locale, `${APP_VERSION} 已经是最新的`, `${APP_VERSION} is the latest`));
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
            color: { dark: '#2a1526', light: '#ffffff' },
          }),
          QRCode.toDataURL(apkUrl, {
            width: 220,
            margin: 2,
            color: { dark: '#2a1526', light: '#ffffff' },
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

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(tr(locale, '链接已复制', 'Link copied'));
    } catch {
      showToast(url);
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
    showToast(tr(locale, '正在更新', 'Updating'));
    await applyPwaReloadUpdate();
  };

  const size = {
    android: updateInfo?.assets.androidApkSizeMb,
    windows: updateInfo?.assets.windowsExeSizeMb,
    iphone: updateInfo?.assets.iosIpaSizeMb,
  }[activeTab];
  const sizeText = size ? tr(locale, `，${size}`, `, ${size}`) : '';
  const qr = activeTab === 'android' ? apkQrDataUrl : activeTab === 'iphone' ? pwaQrDataUrl : null;

  return (
    <Modal open={open} onClose={onClose} title={tr(locale, '手机和电脑版', 'Phone and desktop apps')} maxWidth="max-w-lg">
      <Segmented
        label={tr(locale, '你的设备', 'Your device')}
        value={activeTab}
        onChange={setActiveTab}
        options={[{ id: 'iphone', label: 'iPhone' }, { id: 'android', label: tr(locale, '安卓', 'Android') }, { id: 'windows', label: 'Windows' }]}
      />

      <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-start">
        {activeTab !== 'windows' && (
          <div className="mx-auto h-[148px] w-[148px] shrink-0 rounded-2xl bg-white p-2 sm:mx-0">
            {qr && <img src={qr} alt={tr(locale, '下载二维码', 'Download QR code')} className="h-full w-full" />}
          </div>
        )}
        <div className="min-w-0 flex-1 text-sm leading-relaxed text-ink-2">
          {activeTab === 'iphone' && (
            <>
              <p className="text-ink">{tr(locale, '用相机扫码，在 Safari 里打开。', 'Scan with the camera and open in Safari.')}</p>
              <p className="mt-1.5">
                {tr(locale, '点底部的', 'Tap ')}
                <Share className="mx-1 inline h-4 w-4 align-[-3px] text-ink" aria-label={tr(locale, '分享', 'Share')} />
                {tr(locale, '，选“添加到主屏幕”。以后从桌面打开就是全屏的，也会自动更新。', ', then “Add to Home Screen”. It opens full screen and updates itself.')}
              </p>
            </>
          )}
          {activeTab === 'android' && (
            <>
              <p className="text-ink">{tr(locale, `扫码下载安装包${sizeText}。`, `Scan to download the installer${sizeText}.`)}</p>
              <p className="mt-1.5">{tr(locale, '手机提示“未知来源”时，允许这一次就行。新版本直接盖着装，记录不会丢。', 'Allow the “unknown source” prompt once. New versions install over the old one and keep your records.')}</p>
            </>
          )}
          {activeTab === 'windows' && (
            <>
              <p className="text-ink">{tr(locale, `下载后双击就能用，不用安装${sizeText}。`, `Download and double-click. Nothing to install${sizeText}.`)}</p>
              <p className="mt-1.5">{tr(locale, '可以直接粘贴外卖和体脂秤的截图，让 AI 填。', 'Paste screenshots from delivery apps or your scale and let AI fill them in.')}</p>
            </>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {activeTab === 'iphone' ? (
              <Button onClick={() => void handleCopyUrl(LIVE_PWA_URL)}>{tr(locale, '复制链接', 'Copy link')}</Button>
            ) : (
              <Button onClick={() => openExternalLink(activeTab === 'android' ? apkUrl : exeUrl)}>{tr(locale, '下载', 'Download')}</Button>
            )}
            {activeTab === 'android' && (
              <Button variant="subtle" onClick={() => void handleCopyUrl(apkUrl)}>{tr(locale, '复制链接', 'Copy link')}</Button>
            )}
            {activeTab === 'iphone' && (
              <Button variant="ghost" onClick={() => openExternalLink(ipaUrl)}>{tr(locale, '我要 .ipa 文件', 'Get the .ipa')}</Button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm">
        <span className="flex items-center gap-2 text-ink-2">
          {checking && <Loader2 className="h-4 w-4 animate-spin" />}
          {checking
            ? tr(locale, '正在看有没有新版本', 'Checking for updates')
            : updateInfo?.ok && updateInfo.hasUpdate
              ? tr(locale, `你在用 ${APP_VERSION}，最新是 ${updateInfo.latestVersion}`, `You have ${APP_VERSION}, latest is ${updateInfo.latestVersion}`)
              : updateInfo?.ok
                ? tr(locale, `${APP_VERSION} 已经是最新的`, `${APP_VERSION} is the latest`)
                : tr(locale, `你在用 ${APP_VERSION}，没连上更新服务器`, `You have ${APP_VERSION}. Could not check for updates`)}
        </span>
        {updateInfo?.ok && updateInfo.hasUpdate ? (
          <span className="flex gap-1">
            <Button size="sm" onClick={() => void handlePrimaryUpdateAction()}>{tr(locale, '更新', 'Update')}</Button>
            <Button size="sm" variant="ghost" onClick={() => openExternalLink(updateInfo.releaseUrl)}>{tr(locale, '看改了什么', 'What changed')}</Button>
          </span>
        ) : (
          <span className="-mr-3.5 flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => { onClose(); setNewsOpen(true); }}>{tr(locale, '有什么新的', 'What is new')}</Button>
            <Button size="sm" variant="ghost" disabled={checking} onClick={() => void runUpdateCheck(false)}>{tr(locale, '再查一次', 'Check again')}</Button>
          </span>
        )}
      </div>
    </Modal>
  );
}
