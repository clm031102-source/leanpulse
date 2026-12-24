import { useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { weightTypeStyle } from '@/lib/weightType';
import { NumberField } from '@/components/ui/NumberField';
import { useHealthStore } from '@/store/useHealthStore';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import { toLocalIsoDate } from '@/lib/date';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import type { WeightLogEntry } from '@/types/health';

type Mood = NonNullable<WeightLogEntry['mood']>;

export function QuickWeighModal() {
  const locale = useLocale();
  const setOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const date = useHealthStore((s) => s.selectedDate);
  const logs = useHealthStore((s) => s.weightLogs);
  const profile = useHealthStore((s) => s.profile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const addWeightLog = useHealthStore((s) => s.addWeightLog);

  const last = useMemo(
    () => computeWeightTrendSeries(logs).filter((p) => p.date <= date).at(-1) ?? null,
    [logs, date],
  );
  const startKg = last?.scaleKg ?? profile.startWeightKg;
  const [text, setText] = useState(toDisplayWeight(startKg, unit).toFixed(1));
  const [bodyFat, setBodyFat] = useState<number | null>(null);
  const [mood, setMood] = useState<Mood>('calm');
  const [note, setNote] = useState('');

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
  const span = profile.startWeightKg - profile.targetWeightKg;
  const progress = valid && Math.abs(span) > 0.1 ? (profile.startWeightKg - kg) / span : 0;

  const nudge = (d: number) => setText(Math.max(20, Math.min(660, (Number.isFinite(shown) ? shown : toDisplayWeight(startKg, unit)) + d)).toFixed(1));

  const save = () => {
    if (!valid) return;
    addWeightLog({
      date, weightKg: Number(kg.toFixed(2)), bodyFatPct: bodyFat ?? undefined, mood, note: note.trim() || undefined,
    });
    setOpen(false);
  };

  return (
    <Modal open onClose={() => setOpen(false)} title={tr(locale, '记体重', 'Weigh-in')} subtitle={formatDisplayDateLocalized(date, toLocalIsoDate(), locale)} maxWidth="max-w-md">
      <div className="flex items-center justify-between gap-2 pt-2">
        {([-0.1, 0.1] as const).map((d, k) => (
          <button key={d} type="button" onClick={() => nudge(d)} aria-label={tr(locale, d < 0 ? '减 0.1' : '加 0.1', d < 0 ? 'Minus 0.1' : 'Plus 0.1')} className={`flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/8 text-ink transition hover:bg-ink/14 ${k === 0 ? 'order-first' : 'order-last'}`}>
            {d < 0 ? <Minus className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
          </button>
        ))}
        <label className="flex min-w-0 flex-1 items-baseline justify-center gap-1.5">
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={text}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
              if (e.key === 'ArrowUp') { e.preventDefault(); nudge(0.1); }
              if (e.key === 'ArrowDown') { e.preventDefault(); nudge(-0.1); }
            }}
            aria-label={tr(locale, `体重，单位${weightUnitLabel(unit)}`, `Weight in ${weightUnitLabel(unit)}`)}
            className="lp-inline border-b-2 border-line-2 bg-transparent pb-1 text-center text-[60px] leading-none text-ink outline-none focus:border-yolk"
            style={{ ...weightTypeStyle(progress), width: `${Math.max(3, text.length) * 0.58 + 0.25}em` }}
          />
          <span className="text-sm text-ink-2">{weightUnitLabel(unit)}</span>
        </label>
      </div>
      <p className="mt-3 min-h-10 text-center text-sm leading-relaxed text-ink-2" aria-live="polite">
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

      <div className="mt-4 flex justify-center">
        <Segmented
          label={tr(locale, '今天感觉', 'How you feel')}
          value={mood}
          onChange={setMood}
          options={[
            { id: 'calm', label: tr(locale, '一般', 'Fine') },
            { id: 'great', label: tr(locale, '轻松', 'Great') },
            { id: 'tired', label: tr(locale, '没睡够', 'Tired') },
            { id: 'bloated', label: tr(locale, '有点肿', 'Bloated') },
          ]}
        />
      </div>
      <div className="mt-5 grid grid-cols-5 gap-3">
        <NumberField className="col-span-2" label={tr(locale, '体脂率，可不填', 'Body fat, optional')} suffix="%" step={0.1} min={4} max={60} optional value={bodyFat} placeholder={last?.bodyFatPct ? String(last.bodyFatPct) : undefined} onCommit={setBodyFat} />
        <label className="col-span-3 block text-xs text-ink-2">
          {tr(locale, '备注，可不填', 'Note, optional')}
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr(locale, '昨晚火锅', 'Hotpot last night')} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base placeholder:text-ink-3" />
        </label>
      </div>
      <Button size="lg" className="mt-5 w-full" onClick={save} disabled={!valid}>
        {tr(locale, '记下来', 'Save')}
      </Button>
    </Modal>
  );
}
