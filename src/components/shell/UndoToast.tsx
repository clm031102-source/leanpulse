import { useEffect, useLayoutEffect, useRef } from 'react';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';
import { leave } from '@/lib/leave';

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

  const pill = useRef<HTMLDivElement>(null);
  const id = toast?.id;
  useLayoutEffect(() => {
    if (!id) return;
    const el = pill.current;
    return () => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      leave(el, (copy) => {
        Object.assign(copy.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, zIndex: '69' });
        return [copy.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.9)' }], { duration: 180, easing: 'ease-in', fill: 'forwards' })];
      });
    };
  }, [id]);
  const fromTop = inChat || onHome;

  return (
    <div
      aria-live="polite"
      className={`pointer-events-none fixed inset-x-4 z-[70] flex justify-center ${inChat ? 'safe-top top-0' : onHome ? 'top-[max(0.6rem,env(safe-area-inset-top))] md:bottom-6 md:top-auto' : 'bottom-24 md:bottom-6'}`}
    >
      {toast && !(inChat && toast.mealReceipt) && (
        <div
          key={toast.id}
          ref={pill}
          style={{ '--from': fromTop ? '-28px' : '28px' } as React.CSSProperties}
          className="toast pointer-events-auto flex max-w-lg items-center gap-3 rounded-full bg-ink py-1.5 pl-5 pr-1.5 text-sm text-canvas"
        >
          <span className="py-1 leading-snug">{toast.message}</span>
          {toast.undo ? (
            <button
              type="button"
              onClick={toast.undo}
              className="press relative h-9 shrink-0 cursor-pointer rounded-full bg-yolk px-4 text-xs font-semibold text-on-yolk"
            >
              {/* How long it can still be taken back */}
              <svg className="toast-time" aria-hidden="true"><rect x="1.5" y="1.5" rx="16.5" pathLength={100} /></svg>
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
