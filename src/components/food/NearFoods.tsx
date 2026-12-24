import { useMemo } from 'react';
import { closeFoods } from '@/lib/foodMatch';
import { foodLabel } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import type { FoodItem } from '@/types/health';

/** "Did you mean": the nearest foods, each at the amount already given */
export function NearFoods({ said, catalog, current, kcalOf, onPick, onNone }: {
  said: string;
  catalog: FoodItem[];
  current?: FoodItem;
  kcalOf: (f: FoodItem) => number;
  onPick: (f: FoodItem) => void;
  /** Offered when they can put in their own numbers instead */
  onNone?: () => void;
}) {
  const locale = useLocale();
  const near = useMemo(() => closeFoods(said, catalog, 4, current?.id), [said, catalog, current]);
  if (!near.length && !onNone) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-xs text-ink-3">{current ? tr(locale, '换成', 'Change to') : tr(locale, '是不是', 'Did you mean')}</span>
      {near.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onPick(f)}
          className="cursor-pointer rounded-full bg-ink/8 px-3 py-1.5 text-xs text-ink transition hover:bg-yolk hover:text-on-yolk"
        >
          {foodLabel({ name: f.name, foodId: f.id }, locale, true)}
          <span className="ml-1.5 tabular-nums opacity-65">{kcalOf(f)}</span>
        </button>
      ))}
      {onNone && (
        <button
          type="button"
          onClick={onNone}
          className="cursor-pointer rounded-full px-3 py-1.5 text-xs text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink"
        >
          {tr(locale, '都不是，自己填', 'None, enter my own')}
        </button>
      )}
    </div>
  );
}
