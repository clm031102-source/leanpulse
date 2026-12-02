import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Share,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';

const LIVE_URL = 'https://clm031102-source.github.io/leanpulse/';
const IPA_RELEASE_URL = 'https://github.com/clm031102-source/leanpulse/releases/latest';
const IPA_WORKFLOW_URL = 'https://github.com/clm031102-source/leanpulse/actions/workflows/build-ios-ipa.yml';

export function IphoneAppGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const showToast = useHealthStore((s) => s.showToast);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    import('qrcode')
      .then((QRCode) =>
        QRCode.toDataURL(LIVE_URL, {
          width: 220,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        }),
      )
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(LIVE_URL);
      showToast('已复制链接，去 iPhone Safari 粘贴打开即可安装！');
    } catch {
      showToast('请手动复制网址：' + LIVE_URL);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="安装到我的苹果 iPhone 手机"
      subtitle="拿起 iPhone 扫下方二维码 15 秒落地独立桌面 App，同时也支持下载云端编译的真·原生 .ipa"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        {/* Method 1: Instant Scannable QR Code -> Native-like iOS Standalone App */}
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-emerald-500" />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                方式一：iPhone 相机扫码 · 15 秒装好桌面 App（最推荐）
              </span>
            </div>
            <Badge tone="emerald">免费 · 永久不掉签 · 离线可用</Badge>
          </div>

          <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
            {/* Scannable QR Code */}
            <div className="flex shrink-0 flex-col items-center rounded-2xl bg-white p-2.5 shadow-lg">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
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
              <ol className="space-y-2 text-[var(--text-primary)]">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950">
                    1
                  </span>
                  <span>
                    打开 iPhone 相机扫描左侧二维码，在 <strong>Safari</strong> 中打开在线版。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950">
                    2
                  </span>
                  <span>
                    点击 Safari 底部中间 <Share className="mx-0.5 inline h-3.5 w-3.5 text-cyan-500" />{' '}
                    <strong>「分享」</strong> → <strong>「添加到主屏幕」</strong> → 点右上角「添加」。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950">
                    3
                  </span>
                  <span>
                    点开桌面上的 <strong>LeanPulse 轻律</strong> → 底部切到 <strong>「AI助手」</strong> → 填入你的 DeepSeek Key → 点「测试连通性」通过即可直接多选相册识图！
                  </span>
                </li>
              </ol>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button size="sm" onClick={handleCopyUrl}>
                  <Copy className="h-3.5 w-3.5" />
                  复制链接发微信
                </Button>
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  全屏无地址栏 · 自动同步新版
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Method 2: Real Native iOS .ipa built in Cloud via GitHub Actions macOS Xcode */}
        <div className="lp-surface-2 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Download className="h-4 w-4 text-cyan-500" />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                方式二：真·原生 iOS .ipa 安装包（GitHub 云端 Xcode 自动编译）
              </span>
            </div>
            <Badge tone="cyan">无需 Mac · Capacitor 原生壳</Badge>
          </div>
          <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
            已配置 GitHub Actions 云端 macOS Xcode 流水线自动编译生成含相机与相册权限的原生安装包{' '}
            <code className="rounded bg-slate-500/15 px-1">LeanPulse-iOS-Unsigned.ipa</code>。下载后在 Windows 电脑用{' '}
            <strong>Sideloadly / AltStore / 爱思助手</strong> 签名即可装进你的 iPhone：
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a
              href={IPA_RELEASE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/12 px-3 py-1.5 text-xs font-semibold text-cyan-600 transition hover:bg-cyan-500/20 dark:text-cyan-300"
            >
              <Download className="h-3.5 w-3.5" />
              直链下载最新 .ipa 安装包
            </a>
            <a
              href={IPA_WORKFLOW_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              查看云端编译记录
            </a>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            对比建议：免费个人签名的 .ipa 每 7 天需续签一次；方式一（Safari 添加到主屏幕）永久不掉签且随时自动升级，最省心！
          </div>
        </div>

        <div className="flex justify-end">
          <Button variant="ghost" size="sm" onClick={onClose}>
            知道了
          </Button>
        </div>
      </div>
    </Modal>
  );
}
