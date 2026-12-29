import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { usePresence } from '@/lib/motion';
import { useLocale } from '@/lib/useLocale';

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** How many dialogs are open, so the page only scrolls again when the last one closes */
let openCount = 0;

/**
 * A sheet on phones, a dialog on wider screens. It slides in, keeps focus inside while open,
 * gives focus back when it leaves, and stays mounted just long enough to slide out.
 */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  header,
  children,
  maxWidth = 'max-w-lg',
  bare = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Sits under the title and stays put while the body scrolls */
  header?: ReactNode;
  children: ReactNode;
  maxWidth?: string;
  /** No padding around the body, for content that brings its own */
  bare?: boolean;
}) {
  const locale = useLocale();
  const { mounted, state } = usePresence(open, 260);
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const titleId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // The panel exists one render after `open` when it animates in
  const active = open && mounted;
  useEffect(() => {
    if (!active) return;
    const before = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    if (openCount++ === 0) document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (--openCount === 0) document.body.style.overflow = '';
      before?.focus?.({ preventScroll: true });
    };
  }, [active]);

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-50" data-state={state}>
      <div className="lp-scrim absolute inset-0" data-state={state} onClick={onClose} />
      <div className="pointer-events-none absolute inset-0 flex items-end justify-center sm:items-center sm:p-4" data-state={state}>
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className={cn(
            'lp-sheet pointer-events-auto flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-panel outline-none sm:rounded-[28px]',
            maxWidth,
          )}
        >
          <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-ink/14 sm:hidden" />
          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-3 sm:pt-5">
            <div className="min-w-0">
              <h2 id={titleId} className="font-display text-2xl leading-tight text-ink">
                {title}
              </h2>
              {subtitle && <p className="mt-1 text-xs text-ink-2">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr(locale, '关闭', 'Close')}
              className="lp-press -mr-1.5 -mt-1 cursor-pointer rounded-full p-2 text-ink-2 hover:bg-ink/8 hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {header && <div className="shrink-0 px-5 pb-3">{header}</div>}
          <div className={cn('min-h-0 flex-1 overflow-y-auto', !bare && 'px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-1')}>
            {children}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
