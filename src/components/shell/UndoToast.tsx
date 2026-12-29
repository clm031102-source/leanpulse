import { useEffect, useRef } from 'react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { usePresence } from '@/lib/motion';
import { useHealthStore, type ToastNotice } from '@/store/useHealthStore';

/** Says what just happened and, for a moment, lets it be taken back */
export function UndoToast() {
  const toast = useHealthStore((s) => s.toast);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const clearToast = useHealthStore((s) => s.clearToast);
  const inChat = useHealthStore((s) => s.activeTab === 'ai');
  // On a phone a sheet covers the bottom of the screen, so the notice moves out of its way
  const overSheet = useHealthStore((s) => s.sheet !== null);
  // The chat shows a meal as a receipt in the conversation instead
  const visible = toast && !(inChat && toast.mealReceipt) ? toast : null;
  const { mounted, state } = usePresence(Boolean(visible), 220);
  const last = useRef<ToastNotice | null>(visible);
  if (visible) last.current = visible;
  const shown = visible ?? last.current;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(clearToast, toast.undo ? 6500 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <div
      aria-live="polite"
      className={cn(
        'pointer-events-none fixed inset-x-4 z-[70] flex justify-center',
        inChat ? 'safe-top top-0' : overSheet ? 'max-md:top-[max(0.75rem,env(safe-area-inset-top))] md:bottom-6' : 'bottom-[5.75rem] md:bottom-6',
      )}
    >
      {mounted && shown && (
        <div
          key={shown.id}
          data-state={state}
          data-from={inChat || overSheet ? 'top' : 'bottom'}
          className="lp-toast pointer-events-auto flex max-w-lg items-center gap-4 rounded-full bg-ink py-2.5 pl-5 pr-2.5 text-sm text-canvas"
        >
          <span className="py-1 leading-snug">{shown.message}</span>
          {shown.undo ? (
            <button
              type="button"
              onClick={shown.undo}
              className="lp-press shrink-0 cursor-pointer rounded-full bg-yolk px-3.5 py-1.5 text-xs font-semibold text-on-yolk"
            >
              {tr(locale, '撤销', 'Undo')}
            </button>
          ) : (
            <span className="w-2" />
          )}
        </div>
      )}
    </div>
  );
}
