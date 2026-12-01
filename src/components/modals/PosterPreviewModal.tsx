import { useMemo, useState } from 'react';
import { Download, EyeOff, Moon, Sun } from 'lucide-react';
import { Button, Modal } from '@/components/ui/Primitives';
import {
  exportWeeklySharePosterPng,
  renderWeeklySharePosterDataUrl,
  type SharePosterData,
} from '@/lib/posterExporter';

export function PosterPreviewModal({
  open,
  onClose,
  data,
  onDownloaded,
}: {
  open: boolean;
  onClose: () => void;
  data: SharePosterData;
  onDownloaded: () => void;
}) {
  const [posterTheme, setPosterTheme] = useState<'dark' | 'light'>('dark');
  const [hideAbsoluteWeight, setHideAbsoluteWeight] = useState(true);

  const previewUrl = useMemo(() => {
    if (!open) return null;
    return renderWeeklySharePosterDataUrl(data, {
      theme: posterTheme,
      hideAbsoluteWeight,
    });
  }, [open, data, posterTheme, hideAbsoluteWeight]);

  const handleDownload = () => {
    const ok = exportWeeklySharePosterPng(data, {
      theme: posterTheme,
      hideAbsoluteWeight,
    });
    if (ok) {
      onDownloaded();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="周报打卡海报预览"
      subtitle="支持深浅双配色与隐私脱敏模式，下载后可直接发朋友圈 / 小红书打卡"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-xl bg-slate-500/10 p-1 text-xs">
            <button
              type="button"
              onClick={() => setPosterTheme('dark')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
                posterTheme === 'dark'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              曜石黑
            </button>
            <button
              type="button"
              onClick={() => setPosterTheme('light')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 font-medium transition ${
                posterTheme === 'light'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              薄荷白
            </button>
          </div>

          <label className="lp-surface-2 inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-[var(--text-primary)]">
            <EyeOff className="h-3.5 w-3.5 text-cyan-500" />
            <span>隐藏具体体重数字</span>
            <input
              type="checkbox"
              checked={hideAbsoluteWeight}
              onChange={(e) => setHideAbsoluteWeight(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
          </label>
        </div>

        {/* Live Poster Image Preview */}
        {previewUrl && (
          <div className="flex justify-center rounded-2xl border border-[var(--border-subtle)] bg-slate-950/30 p-3">
            <img
              src={previewUrl}
              alt="LeanPulse 周报打卡海报预览"
              className="max-h-[460px] w-auto rounded-2xl shadow-2xl"
            />
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            关闭
          </Button>
          <Button onClick={handleDownload}>
            <Download className="h-4 w-4" />
            下载 960×1200 高清 PNG
          </Button>
        </div>
      </div>
    </Modal>
  );
}
