import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { LIFTS } from '@/data/lifts';
import { formatPastDay } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { fromShownWeight, lastSets, liftById, liftLabel, liftNamed, liftUnit, setsText, shownWeight, type LiftUnit } from '@/lib/lifts';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { LiftEntry, LiftSet } from '@/types/health';

const FIRST_TIME = ['bench-press', 'squat', 'deadlift', 'db-shoulder-press', 'pull-up', 'lat-pulldown'];

/** What was lifted, set by set. Adding an exercise starts from what was done last time. */
export function LiftEditor({ value, onChange, date }: { value: LiftEntry[]; onChange: (next: LiftEntry[]) => void; date: string }) {
  const locale = useLocale();
  const logs = useHealthStore((s) => s.exerciseLogs);
  const unit = useHealthStore((s) => liftUnit(s.preferences.weightUnit ?? 'kg'));
  const [query, setQuery] = useState('');

  // Their own exercises first, latest on top
  const used = useMemo(() => {
    const seen = new Map<string, Pick<LiftEntry, 'id' | 'name'>>();
    for (const e of [...logs].sort((a, b) => (a.date < b.date ? 1 : -1))) {
      for (const l of e.lifts ?? []) if (!seen.has(l.id)) seen.set(l.id, { id: l.id, name: l.name });
    }
    return [...seen.values()];
  }, [logs]);

  const q = query.trim().toLowerCase();
  const options = useMemo(() => {
    const taken = new Set(value.map((l) => l.id));
    if (!q) {
      const mine = used.filter((l) => !taken.has(l.id)).slice(0, 8);
      return mine.length ? mine : FIRST_TIME.filter((id) => !taken.has(id)).map((id): Pick<LiftEntry, 'id' | 'name'> => ({ id }));
    }
    const known = LIFTS.filter((l) => [l.zh, l.en, ...l.aka].some((n) => n.toLowerCase().includes(q))).map((l): Pick<LiftEntry, 'id' | 'name'> => ({ id: l.id }));
    const own = used.filter((l) => l.name?.toLowerCase().includes(q));
    return [...own, ...known].filter((l) => !taken.has(l.id)).slice(0, 8);
  }, [q, used, value]);

  const add = (lift: Pick<LiftEntry, 'id' | 'name'>) => {
    const last = lastSets(logs, lift.id, date);
    const def = liftById(lift.id);
    const plain: LiftSet = def?.timed ? { kg: 0, reps: 60 } : { kg: def && (def.body || def.group === '核心') ? 0 : fromShownWeight(unit === 'lbs' ? 45 : 20, unit), reps: 10 };
    onChange([...value, { ...lift, sets: last?.sets ?? [plain, plain, plain] }]);
    setQuery('');
  };
  const change = (i: number, sets: LiftSet[]) => onChange(sets.length ? value.map((l, k) => (k === i ? { ...l, sets } : l)) : value.filter((_, k) => k !== i));

  return (
    <div className="space-y-4">
      {value.map((lift, i) => {
        const last = lastSets(logs, lift.id, date);
        const timed = liftById(lift.id)?.timed;
        return (
          <div key={lift.id} className="rounded-2xl bg-ink/6 px-4 pb-3 pt-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold text-ink">{liftLabel(lift, locale)}</span>
              <span className="min-w-0 truncate text-right text-xs text-ink-3">
                {last && tr(locale, `上次 ${formatPastDay(last.date, date)}：${setsText(last.sets, unit, 'zh', timed)}`, `Last ${formatPastDay(last.date, date)}: ${setsText(last.sets, unit, 'en', timed)}`)}
              </span>
            </div>
            <ul className="mt-2">
              {lift.sets.map((set, k) => (
                <SetRow
                  key={k}
                  n={k + 1}
                  set={set}
                  unit={unit}
                  timed={timed}
                  onChange={(next) =>
                    // Sets below that were the same follow along, so three equal sets take one edit
                    change(i, lift.sets.map((s, at) => (at === k ? next : at > k && s.kg === set.kg && s.reps === set.reps ? next : s)))
                  }
                  onRemove={() => change(i, lift.sets.filter((_, at) => at !== k))}
                />
              ))}
            </ul>
            <button
              type="button"
              onClick={() => change(i, [...lift.sets, lift.sets[lift.sets.length - 1]])}
              className="-ml-1.5 mt-1 inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-2 text-xs text-ink-2 hover:bg-ink/8 hover:text-ink"
            >
              <Plus className="h-3.5 w-3.5" />
              {tr(locale, '再来一组', 'Another set')}
            </button>
          </div>
        );
      })}

      <div>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !q || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add(options[0] ?? liftNamed(query));
          }}
          placeholder={value.length ? tr(locale, '再加一个动作', 'Add another exercise') : tr(locale, '练了什么？卧推、深蹲', 'What did you do? Bench, squat')}
          aria-label={tr(locale, '加动作', 'Add exercise')}
          className="lp-field h-10 w-full rounded-full px-4 text-sm"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {options.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => add(l)}
              className="cursor-pointer rounded-full bg-ink/8 px-3 py-1.5 text-xs text-ink transition hover:bg-yolk hover:text-on-yolk"
            >
              {liftLabel(l, locale)}
            </button>
          ))}
          {q && !options.some((l) => liftLabel(l, locale).toLowerCase() === q) && (
            <button
              type="button"
              onClick={() => add(liftNamed(query))}
              className="cursor-pointer rounded-full px-3 py-1.5 text-xs text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink"
            >
              {tr(locale, `就叫「${query.trim()}」`, `Call it “${query.trim()}”`)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function SetRow({ n, set, unit, timed, onChange, onRemove }: {
  n: number;
  set: LiftSet;
  unit: LiftUnit;
  timed?: boolean;
  onChange: (next: LiftSet) => void;
  onRemove: () => void;
}) {
  const locale = useLocale();
  return (
    <li className="flex items-center gap-2 py-1 text-xs text-ink-2">
      <span className="w-4 text-ink-3 tabular-nums">{n}</span>
      <Amount
        value={shownWeight(set.kg, unit)}
        label={tr(locale, `第 ${n} 组的重量`, `Weight of set ${n}`)}
        suffix={unit === 'lbs' ? tr(locale, '磅', 'lb') : tr(locale, '公斤', 'kg')}
        onCommit={(v) => onChange({ ...set, kg: Math.round(fromShownWeight(Math.min(1000, v), unit) * 100) / 100 })}
      />
      <span aria-hidden="true">×</span>
      <Amount
        value={set.reps}
        label={timed ? tr(locale, `第 ${n} 组的秒数`, `Seconds of set ${n}`) : tr(locale, `第 ${n} 组的次数`, `Reps of set ${n}`)}
        suffix={timed ? tr(locale, '秒', 's') : tr(locale, '次', 'reps')}
        onCommit={(v) => onChange({ ...set, reps: Math.max(1, Math.min(600, Math.round(v))) })}
      />
      <button type="button" onClick={onRemove} aria-label={tr(locale, `去掉第 ${n} 组`, `Remove set ${n}`)} className="-mr-1.5 ml-auto cursor-pointer rounded-full p-1.5 text-ink-3 hover:bg-ink/8 hover:text-ink">
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

/** Small number in a pill that lets "62.5" be typed before it counts */
function Amount({ value, label, suffix, onCommit }: { value: number; label: string; suffix: string; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="flex items-center rounded-full bg-ink/8 pr-3 focus-within:bg-ink/16">
      <input
        type="number"
        inputMode="decimal"
        min={0}
        step="any"
        value={draft ?? value}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const n = Number(draft);
          if (draft !== null && draft.trim() !== '' && Number.isFinite(n) && n >= 0 && n !== value) onCommit(n);
          setDraft(null);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="lp-inline no-spinner h-9 w-14 bg-transparent pr-1 text-right text-sm font-semibold tabular-nums text-ink outline-none"
      />
      {suffix}
    </label>
  );
}
