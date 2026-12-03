import { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useHealthStore } from '@/store/useHealthStore';

export function UndoToast() {
  const toast = useHealthStore((s) => s.toast);
  const clearToast = useHealthStore((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), 4500);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  if (!toast) return null;

  return (
    <div className="fixed bottom-20 left-1/2 z-[70] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 md:bottom-6">
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-slate-900/95 px-4 py-3 text-sm text-slate-100 shadow-2xl backdrop-blur-md">
        <span className="leading-snug">{toast.message}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {toast.undo && (
            <button
              onClick={toast.undo}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/30"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              撤销
            </button>
          )}
          <button
            onClick={clearToast}
            aria-label="关闭提示"
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
