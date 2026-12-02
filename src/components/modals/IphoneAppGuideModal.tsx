import { CheckCircle2, Copy, Share, Smartphone, Sparkles, Terminal } from 'lucide-react';
import { Badge, Button, Modal } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';

const LIVE_URL = 'https://clm031102-source.github.io/leanpulse/';

export function IphoneAppGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const showToast = useHealthStore((s) => s.showToast);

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
      subtitle="支持零成本 30 秒变成全屏独立桌面 App（永久不掉签），也内置 Capacitor 原生 Xcode 打包工程"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4 text-xs">
        {/* Method 1: Native-like iOS Standalone PWA */}
        <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-emerald-500" />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                方式一：30 秒安装到 iPhone 桌面（最推荐）
              </span>
            </div>
            <Badge tone="emerald">免费 · 永久不掉签 · 离线可用</Badge>
          </div>
          <p className="mt-1.5 text-[var(--text-secondary)]">
            已专门为 iPhone 适配 180×180 高清桌面图标、灵动岛安全区、无浏览器地址栏全屏体验、直接调起相册/拍照与 DeepSeek 识图！
          </p>

          <ol className="mt-3 space-y-2 text-[var(--text-primary)]">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950">
                1
              </span>
              <span>
                用 iPhone 自带 <strong>Safari 浏览器</strong> 打开网址：
                <code className="ml-1 rounded bg-slate-500/15 px-1.5 py-0.5 font-mono text-[11px] text-emerald-500">
                  {LIVE_URL}
                </code>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950">
                2
              </span>
              <span>
                点击 Safari 底部正中央的 <Share className="mx-0.5 inline h-3.5 w-3.5 text-cyan-500" />{' '}
                <strong>「分享」</strong> 按钮，向上滑动找到并点击 <strong>「添加到主屏幕」</strong>。
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-slate-950">
                3
              </span>
              <span>
                回到 iPhone 桌面点击 <strong>LeanPulse 轻律</strong> 图标打开：全屏原生手感，平时截图后打开点右下角{' '}
                <strong>「AI 识图」</strong> 选最近截屏即可自动填完当天数据！
              </span>
            </li>
          </ol>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={handleCopyUrl}>
              <Copy className="h-3.5 w-3.5" />
              复制 iPhone 安装链接
            </Button>
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              支持深色/浅色主题与本地离线存储
            </span>
          </div>
        </div>

        {/* Method 2: True Native iOS App via Capacitor */}
        <div className="lp-surface-2 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-cyan-500" />
              <span className="text-sm font-bold text-[var(--text-primary)]">
                方式二：打包真·原生 iOS App（Capacitor + Xcode）
              </span>
            </div>
            <Badge tone="cyan">支持 TestFlight / App Store</Badge>
          </div>
          <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
            仓库已内置 <code className="rounded bg-slate-500/15 px-1">capacitor.config.ts</code> 与完整指引{' '}
            <code className="rounded bg-slate-500/15 px-1">docs/IOS_APP_GUIDE.md</code>。如你后续有 Mac（或使用 GitHub Actions macOS 构建），3 条命令即可生成原生 iOS 工程安装到自己的 iPhone：
          </p>
          <pre className="mt-2 overflow-x-auto rounded-xl bg-slate-950/80 p-3 font-mono text-[11px] text-emerald-300">
{`npm install @capacitor/core @capacitor/cli @capacitor/ios
npm run build && npx cap add ios && npx cap sync ios
npx cap open ios   # 在 Xcode 中连接 iPhone 点击 Run`}
          </pre>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            提示：在 Windows 环境下无需 Mac，方式一（iOS Safari 添加到主屏幕）已拥有 95% 原生 App 体验且随时同步最新版本。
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
