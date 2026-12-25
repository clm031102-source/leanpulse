import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';
import { leave } from '@/lib/leave';
import { useStreak, useStreakUp } from '@/lib/useStreak';
import { toLocalIsoDate } from '@/lib/date';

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

  // The one that makes today count brings the days in a row with it
  const today = toLocalIsoDate();
  const [up, setUp] = useState<{ days: number; toast: string } | null>(null);
  useStreakUp(useStreak(today).currentStreak, today, (days, id) => setUp({ days, toast: id }));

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
      className={`pointer-events-none fixed inset-x-4 z-[70] flex flex-col items-center gap-2 ${inChat ? 'safe-top top-0' : onHome ? 'top-[max(0.6rem,env(safe-area-inset-top))] md:bottom-6 md:top-auto' : 'bottom-24 md:bottom-6'}`}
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
      {toast && up?.toast === toast.id && (
        <p className="streak-up">
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <circle cx="12" cy="12" r="4.6" fill="var(--on-yolk)" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M12 4.4V1.6" transform={`rotate(${a} 12 12)`} stroke="var(--on-yolk)" strokeWidth="2.4" strokeLinecap="round" />)}
          </svg>
          {tr(locale, `连续 ${up.days} 天`, `${up.days} days in a row`)}
        </p>
      )}
    </div>
  );
}
