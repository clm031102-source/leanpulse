import { useMemo, useState } from 'react';
import { CheckCircle2, History, Timer, Trash2 } from 'lucide-react';
import { useHealthStore } from '@/store/useHealthStore';
import { analyzeFastingHistory } from '@/lib/fastingAnalytics';
import { getProtocolHours } from '@/lib/nutrition';
import { Badge, Button, Card } from '@/components/ui/Primitives';

const QUICK_RETRO_PRESETS = [
  { hours: 14, label: '补录 14h (20:30→10:30)' },
  { hours: 16, label: '补录 16h (20:00→12:00)' },
  { hours: 18, label: '补录 18h (19:00→13:00)' },
];

export function FastingHistoryCard() {
  const fastingSessions = useHealthStore((s) => s.fastingSessions);
  const profile = useHealthStore((s) => s.profile);
  const logCompletedFast = useHealthStore((s) => s.logCompletedFast);
  const deleteFastingSession = useHealthStore((s) => s.deleteFastingSession);

  const [customHours, setCustomHours] = useState('16');
  const protocolHours = getProtocolHours(profile.fastingProtocol, profile.customFastingHours);

  const summary = useMemo(
    () => analyzeFastingHistory(fastingSessions),
    [fastingSessions],
  );

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="h-4 w-4 text-amber-500" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            轻断食节律统计 &amp; 忘点计时补录
          </h2>
        </div>
        <Badge tone="amber">方案 {profile.fastingProtocol}</Badge>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        昨晚吃完饭忘了点“开始断食”？中午开餐时点一下即可补录昨夜断食时长，完整保留坚持统计
      </p>

      {/* 3 Mini KPI Stats */}
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="lp-surface-2 rounded-xl px-2 py-2">
          <div className="text-[10px] text-[var(--text-muted)]">近14天完成</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
            {summary.completed14d} 次
          </div>
        </div>
        <div className="lp-surface-2 rounded-xl px-2 py-2">
          <div className="text-[10px] text-[var(--text-muted)]">平均时长</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-amber-500">
            {summary.avgDurationHours > 0 ? `${summary.avgDurationHours}h` : '--'}
          </div>
        </div>
        <div className="lp-surface-2 rounded-xl px-2 py-2">
          <div className="text-[10px] text-[var(--text-muted)]">达标率</div>
          <div className="mt-0.5 text-sm font-extrabold tabular-nums text-emerald-500">
            {summary.completedTotal > 0 ? `${summary.goalHitRatePct}%` : '--'}
          </div>
        </div>
      </div>

      {/* 1-Click Retroactive Presets + Custom Hours */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {QUICK_RETRO_PRESETS.map((p) => (
          <button
            key={p.hours}
            type="button"
            onClick={() => logCompletedFast(p.hours, protocolHours)}
            className="lp-surface-2 cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition hover:border-amber-500/45 hover:text-amber-500"
          >
            + {p.label}
          </button>
        ))}
      </div>

      <div className="mt-2.5 flex items-center gap-2">
        <input
          type="number"
          min={4}
          max={36}
          step={0.5}
          value={customHours}
          onChange={(e) => setCustomHours(e.target.value)}
          aria-label="自定义补录断食小时数"
          className="w-20 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-2.5 py-1.5 text-center text-xs font-semibold tabular-nums"
        />
        <span className="text-xs text-[var(--text-muted)]">小时</span>
        <Button
          size="sm"
          variant="subtle"
          onClick={() => logCompletedFast(Number(customHours) || 16, protocolHours)}
        >
          <History className="h-3.5 w-3.5 text-amber-500" />
          补录本次断食
        </Button>
      </div>

      {/* Recent Completed Sessions */}
      {summary.recentSessions.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
          {summary.recentSessions.map((item) => (
            <div
              key={item.id}
              className="lp-surface-2 flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px]"
            >
              <div className="flex items-center gap-2 tabular-nums">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    item.hitTarget ? 'text-emerald-500' : 'text-amber-500'
                  }`}
                />
                <span className="text-[var(--text-secondary)]">{item.endDateLabel}</span>
                <strong className="text-[var(--text-primary)]">{item.durationHours}h</strong>
                <span className="text-[10px] text-[var(--text-muted)]">
                  / 目标 {item.targetHours}h
                </span>
              </div>
              <button
                type="button"
                onClick={() => deleteFastingSession(item.id)}
                aria-label="删除该条断食记录"
                className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-orange-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
