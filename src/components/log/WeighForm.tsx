import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { MOOD_LABEL } from '@/lib/labels';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { useLocale } from '@/lib/useLocale';
import { lightness, weightTypeStyle } from '@/lib/weightType';
import { useHealthStore } from '@/store/useHealthStore';
import type { WeightLogEntry } from '@/types/health';
import { NumberField } from '@/components/ui/NumberField';
import { Button, Segmented } from '@/components/ui/Primitives';
import { Tape } from '@/components/ui/Tape';

type Mood = NonNullable<WeightLogEntry['mood']>;

/** Slide or type a weight. How it felt and what was special can be added, but nobody is asked */
export function WeighForm({ onSaved, onDraft, focus = false }: {
  onSaved: (kg: number) => void;
  /** The weight as it is being set, null once this is gone */
  onDraft?: (kg: number | null) => void;
  /** Start with the figure selected, for people with a keyboard */
  focus?: boolean;
}) {
  const locale = useLocale();
  const date = useHealthStore((s) => s.selectedDate);
  const logs = useHealthStore((s) => s.weightLogs);
  const profile = useHealthStore((s) => s.profile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const addWeightLog = useHealthStore((s) => s.addWeightLog);

  const last = useMemo(() => computeWeightTrendSeries(logs).filter((p) => p.date <= date).at(-1) ?? null, [logs, date]);
  const startKg = last?.scaleKg ?? profile.startWeightKg;
  const start = Number(toDisplayWeight(startKg, unit).toFixed(1));
  const [text, setText] = useState(start.toFixed(1));
  const [bodyFat, setBodyFat] = useState<number | null>(null);
  const [mood, setMood] = useState<Mood>('calm');
  const [note, setNote] = useState('');
  const [more, setMore] = useState(false);

  const shown = Number(text);
  const kg = text.trim() && Number.isFinite(shown) ? fromDisplayWeight(shown, unit) : NaN;
  const valid = kg >= 25 && kg <= 300;
  const trendKg = useMemo(
    () =>
      valid
        ? (computeWeightTrendSeries([...logs, { id: 'preview', date, weightKg: kg, createdAt: Number.MAX_SAFE_INTEGER }]).find((p) => p.date === date)?.trendKg ?? kg)
        : null,
    [logs, date, kg, valid],
  );
  // A slipped digit is far more likely than losing 4 kg since the last reading
  const jump = valid && last ? kg - last.scaleKg : 0;
  const reach = unit === 'kg' ? 15 : 30;
  const nudge = (d: number) => setText(Math.max(20, Math.min(660, (Number.isFinite(shown) ? shown : start) + d)).toFixed(1));

  const tell = useRef(onDraft);
  useEffect(() => { tell.current = onDraft; }, [onDraft]);
  useEffect(() => { tell.current?.(valid ? kg : null); }, [kg, valid]);
  useEffect(() => () => tell.current?.(null), []);

  const save = () => {
    if (!valid) return;
    addWeightLog({ date, weightKg: Number(kg.toFixed(2)), bodyFatPct: bodyFat ?? undefined, mood, note: note.trim() || undefined });
    onSaved(kg);
  };

  return (
    <div>
      <label className="flex items-baseline justify-center gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          autoFocus={focus}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'ArrowUp') { e.preventDefault(); nudge(0.1); }
            if (e.key === 'ArrowDown') { e.preventDefault(); nudge(-0.1); }
          }}
          aria-label={tr(locale, `体重，单位${weightUnitLabel(unit)}`, `Weight in ${weightUnitLabel(unit)}`)}
          className="lp-inline bg-transparent text-center text-[64px] leading-none text-ink outline-none"
          style={{ ...weightTypeStyle(valid ? lightness(profile, kg) : 0), width: `${Math.max(3, text.length) * 0.58 + 0.25}em` }}
        />
        <span className="text-sm text-ink-2">{weightUnitLabel(unit)}</span>
      </label>
      <p className="mx-auto mt-1.5 min-h-10 max-w-[34ch] text-center text-sm leading-snug text-ink-2" aria-live="polite">
        {!valid
          ? tr(locale, '填一个 25 到 300 公斤之间的数。', 'Enter a weight between 25 and 300 kg.')
          : Math.abs(jump) >= 4
            ? tr(locale, `和上次差 ${formatWeight(Math.abs(jump), unit, 1)}，确认没按错？`, `${formatWeight(Math.abs(jump), unit, 1)} away from last time. Is that right?`)
            : trendKg !== null
              ? tr(
                  locale,
                  `去掉水分波动，大约是 ${formatWeight(trendKg, unit, 1)}。${jump > 0.4 ? '今天高一点不用在意。' : ''}`,
                  `Smoothed for water, about ${formatWeight(trendKg, unit, 1)}.${jump > 0.4 ? ' Nothing to worry about today.' : ''}`,
                )
              : null}
      </p>
      <div className="mt-2">
        <Tape
          value={Number.isFinite(shown) && text.trim() ? shown : start}
          min={Math.max(20, Math.floor(start - reach))} max={Math.ceil(start + reach)} step={0.1}
          label={tr(locale, '滑动选体重', 'Slide to set the weight')}
          text={formatWeight(valid ? kg : startKg, unit, 1)}
          mark={(v) => String(Math.round(v))}
          onChange={(v) => setText(v.toFixed(1))}
        />
      </div>

      {more && (
        <div className="fade-in mt-4 space-y-4">
          <div className="flex justify-center">
            <Segmented
              label={tr(locale, '今天感觉', 'How you feel')}
              value={mood}
              onChange={setMood}
              options={(['calm', 'great', 'tired', 'bloated'] as const).map((m) => ({ id: m, label: MOOD_LABEL[m][locale] }))}
            />
          </div>
          <div className="grid grid-cols-5 gap-3">
            <NumberField className="col-span-2" label={tr(locale, '体脂率', 'Body fat')} suffix="%" step={0.1} min={4} max={60} optional value={bodyFat} placeholder={last?.bodyFatPct ? String(last.bodyFatPct) : undefined} onCommit={setBodyFat} />
            <label className="col-span-3 block text-xs text-ink-2">
              {tr(locale, '备注', 'Note')}
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr(locale, '昨晚火锅', 'Hotpot last night')} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base placeholder:text-ink-3" />
            </label>
          </div>
        </div>
      )}
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button variant="ghost" className="-ml-3" aria-expanded={more} onClick={() => setMore((v) => !v)}>
          {tr(locale, '体脂、感觉、备注', 'Body fat, mood, note')}
          <ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} />
        </Button>
        <Button size="lg" onClick={save} disabled={!valid}>{tr(locale, '记下来', 'Save')}</Button>
      </div>
    </div>
  );
}
