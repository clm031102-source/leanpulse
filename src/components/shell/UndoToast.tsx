import { useEffect } from 'react';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';

export function UndoToast() {
  const toast = useHealthStore((s) => s.toast);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const clearToast = useHealthStore((s) => s.clearToast);
  const inChat = useHealthStore((s) => s.activeTab === 'ai');
  // On the first page the row that was just tapped is at the bottom
  const onHome = useHealthStore((s) => s.activeTab === 'dashboard');

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => clearToast(), toast.undo ? 6500 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-4 z-[70] flex justify-center ${inChat ? 'safe-top top-0' : onHome ? 'top-[max(0.6rem,env(safe-area-inset-top))] md:bottom-6 md:top-auto' : 'bottom-24 md:bottom-6'}`}
    >
      {toast && !(inChat && toast.mealReceipt) && (
        <div
          key={toast.id}
          className="sheet-up pointer-events-auto flex max-w-lg items-center gap-4 rounded-full bg-ink py-2.5 pl-5 pr-2.5 text-sm text-canvas"
        >
          <span className="py-1 leading-snug">{toast.message}</span>
          {toast.undo ? (
            <button
              type="button"
              onClick={toast.undo}
              className="shrink-0 cursor-pointer rounded-full bg-yolk px-3.5 py-1.5 text-xs font-semibold text-on-yolk"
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
