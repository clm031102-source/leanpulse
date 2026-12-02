import { useEffect, useState } from 'react';
import { Scale, Sparkles } from 'lucide-react';
import { Modal, Button } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import {
  formatWeight,
  fromDisplayWeight,
  toDisplayWeight,
  weightUnitLabel,
} from '@/lib/units';
import type { WeightLogEntry } from '@/types/health';

const MOODS: { id: NonNullable<WeightLogEntry['mood']>; label: string; emoji: string }[] = [
  { id: 'great', label: '轻盈状态佳', emoji: '✨' },
  { id: 'calm', label: '平稳正常', emoji: '😌' },
  { id: 'tired', label: '睡眠偏少', emoji: '😴' },
  { id: 'bloated', label: '重口微水肿', emoji: '💧' },
];

export function QuickWeighModal() {
  const open = useHealthStore((s) => s.quickWeighOpen);
  const setOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const profile = useHealthStore((s) => s.profile);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const addWeightLog = useHealthStore((s) => s.addWeightLog);

  const series = computeWeightTrendSeries(weightLogs);
  const latest = series[series.length - 1];
  const initialKg = latest?.scaleKg ?? profile.startWeightKg;

  const [weightStr, setWeightStr] = useState(toDisplayWeight(initialKg, weightUnit).toFixed(1));
  const [bodyFatStr, setBodyFatStr] = useState(
    profile.bodyFatPct ? profile.bodyFatPct.toFixed(1) : '',
  );
  const [mood, setMood] = useState<NonNullable<WeightLogEntry['mood']>>('calm');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setWeightStr(toDisplayWeight(initialKg, weightUnit).toFixed(1));
    }
  }, [open, weightUnit, initialKg]);

  const parsedDisplay = Number(weightStr);
  const parsedWeightKg = Number.isFinite(parsedDisplay)
    ? fromDisplayWeight(parsedDisplay, weightUnit)
    : NaN;
  const validWeight =
    Number.isFinite(parsedWeightKg) && parsedWeightKg >= 25 && parsedWeightKg <= 300;
  const previewTrendKg =
    validWeight && latest
      ? Number((latest.trendKg + 0.1 * (parsedWeightKg - latest.trendKg)).toFixed(2))
      : validWeight
        ? parsedWeightKg
        : null;

  const adjust = (deltaDisplay: number) => {
    const base = Number.isFinite(parsedDisplay)
      ? parsedDisplay
      : toDisplayWeight(initialKg, weightUnit);
    setWeightStr(Math.max(20, Math.min(600, base + deltaDisplay)).toFixed(1));
  };

  const handleSave = () => {
    if (!validWeight) return;
    const bf = Number(bodyFatStr);
    addWeightLog({
      date: selectedDate,
      weightKg: Number(parsedWeightKg.toFixed(2)),
      bodyFatPct: Number.isFinite(bf) && bf >= 4 && bf <= 60 ? Number(bf.toFixed(1)) : undefined,
      mood,
      note: note.trim() || undefined,
    });
    setNote('');
    setOpen(false);
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="记录晨起体重"
      subtitle={`日期：${selectedDate} · 系统将自动以 EMA 算法过滤短期水肿波动`}
    >
      <div className="space-y-5">
        {/* Big numeric stepper */}
        <div className="lp-surface-2 rounded-2xl p-4 text-center">
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => adjust(-0.5)}
              className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-emerald-500/40"
            >
              -0.5
            </button>
            <button
              type="button"
              onClick={() => adjust(-0.1)}
              className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-emerald-500/40"
            >
              -0.1
            </button>
            <div className="flex items-baseline gap-1">
              <input
                type="number"
                step="0.1"
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value)}
                aria-label={`体重（${weightUnitLabel(weightUnit)}）`}
                className="no-spinner w-24 bg-transparent text-center text-3xl font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
              />
              <span className="text-sm font-medium text-[var(--text-muted)]">
                {weightUnitLabel(weightUnit)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => adjust(0.1)}
              className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)] hover:border-emerald-500/40"
            >
              +0.1
            </button>
            <button
              type="button"
              onClick={() => adjust(0.5)}
              className="cursor-pointer rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-emerald-500/40"
            >
              +0.5
            </button>
          </div>
          {previewTrendKg !== null && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs text-emerald-600 dark:text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              记录后平滑趋势体重预计为{' '}
              <strong className="tabular-nums">{formatWeight(previewTrendKg, weightUnit, 2)}</strong>
            </div>
          )}
        </div>

        {/* Optional body fat */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              体脂率 %（选填）
            </label>
            <input
              type="number"
              step="0.1"
              placeholder="例如 21.5"
              value={bodyFatStr}
              onChange={(e) => setBodyFatStr(e.target.value)}
              className="lp-surface-2 w-full rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              距目标体重
            </label>
            <div className="lp-surface-2 flex h-[42px] items-center gap-2 rounded-xl px-3.5 text-sm tabular-nums text-[var(--text-secondary)]">
              <Scale className="h-4 w-4 text-cyan-500" />
              {validWeight
                ? formatWeight(parsedWeightKg - profile.targetWeightKg, weightUnit, 1)
                : '--'}
            </div>
          </div>
        </div>

        {/* Mood / Water retention tag */}
        <div>
          <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
            今日体感状态（帮助识别水肿波动）
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MOODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMood(m.id)}
                className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                  mood === m.id
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="mr-1">{m.emoji}</span>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            备注（选填）
          </label>
          <input
            type="text"
            placeholder="例如：昨晚聚餐偏咸 / 晨跑后空腹"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="lp-surface-2 w-full rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button onClick={handleSave} disabled={!validWeight}>
            保存体重记录
          </Button>
        </div>
      </div>
    </Modal>
  );
}
