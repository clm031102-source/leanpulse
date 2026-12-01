import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Modal, Button } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';
import { ACTIVITY_MULTIPLIERS, calculateDailyTargetPlan } from '@/lib/nutrition';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import type { ActivityLevel, Gender, UserProfile } from '@/types/health';

const PACE_PRESETS = [
  { rate: -0.35, title: '温和无痛', desc: '0.35 kg/周 · 几乎无饥饿感，最易长期坚持' },
  { rate: -0.5, title: '科学黄金', desc: '0.50 kg/周 · 兼顾减脂效率与肌肉保留' },
  { rate: -0.7, title: '高效冲刺', desc: '0.70 kg/周 · 适合基数较大、自律度高人群' },
  { rate: 0, title: '塑形维持', desc: '0.00 kg/周 · 保持体重同时优化体脂结构' },
];

export function OnboardingModal() {
  const open = useHealthStore((s) => s.onboardingOpen);
  const setOpen = useHealthStore((s) => s.setOnboardingOpen);
  const resetToFreshProfile = useHealthStore((s) => s.resetToFreshProfile);
  const existingProfile = useHealthStore((s) => s.profile);

  const [name, setName] = useState('我');
  const [gender, setGender] = useState<Gender>(existingProfile.gender);
  const [age, setAge] = useState(String(existingProfile.age));
  const [heightCm, setHeightCm] = useState(String(existingProfile.heightCm));
  const [startWeightKg, setStartWeightKg] = useState('72.0');
  const [targetWeightKg, setTargetWeightKg] = useState('65.0');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>('light');
  const [weeklyRateKg, setWeeklyRateKg] = useState(-0.5);

  const todayIso = toLocalIsoDate();
  const wStart = Number(startWeightKg) || 70;
  const wTarget = Number(targetWeightKg) || 65;

  const draftProfile: UserProfile = {
    ...existingProfile,
    name: name.trim() || '我',
    gender,
    age: Math.max(14, Math.min(90, Number(age) || 28)),
    heightCm: Math.max(120, Math.min(230, Number(heightCm) || 170)),
    startWeightKg: wStart,
    targetWeightKg: wTarget,
    bodyFatPct: null,
    activityLevel,
    weeklyRateKg,
    goalMode: weeklyRateKg < 0 ? 'lose' : weeklyRateKg > 0 ? 'gain' : 'maintain',
    calibratedTdee: null,
    calorieCyclingEnabled: false,
  };

  const previewPlan = calculateDailyTargetPlan(draftProfile, wStart, todayIso, 0);
  const weeks =
    weeklyRateKg < 0 && wStart > wTarget ? Math.ceil((wStart - wTarget) / Math.abs(weeklyRateKg)) : null;
  const eta = weeks ? addDaysIso(todayIso, weeks * 7) : null;

  const handleLaunch = () => {
    resetToFreshProfile(draftProfile);
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="创建你的专属减脂档案"
      subtitle="清空演示数据，按你的真实身体指标自动生成科学热量与宏量方案"
      maxWidth="max-w-xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">称呼</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">生理性别</label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['male', 'female'] as Gender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`cursor-pointer rounded-xl py-2 text-xs font-medium ${
                    gender === g
                      ? 'bg-emerald-500 text-slate-950'
                      : 'lp-surface-2 text-[var(--text-secondary)]'
                  }`}
                >
                  {g === 'male' ? '男' : '女'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">年龄</label>
            <input
              type="number"
              value={age}
              onChange={(e) => setAge(e.target.value)}
              className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">身高 (cm)</label>
            <input
              type="number"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">当前体重 (kg)</label>
            <input
              type="number"
              step="0.1"
              value={startWeightKg}
              onChange={(e) => setStartWeightKg(e.target.value)}
              className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">目标体重 (kg)</label>
            <input
              type="number"
              step="0.1"
              value={targetWeightKg}
              onChange={(e) => setTargetWeightKg(e.target.value)}
              className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">日常活动水平</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).slice(0, 4).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setActivityLevel(lvl)}
                className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                  activityLevel === lvl
                    ? 'border-emerald-500 bg-emerald-500/12'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {ACTIVITY_MULTIPLIERS[lvl].labelZh}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                  {ACTIVITY_MULTIPLIERS[lvl].descZh}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-[var(--text-secondary)]">减脂节奏</label>
          <div className="grid grid-cols-2 gap-2">
            {PACE_PRESETS.map((p) => (
              <button
                key={p.rate}
                type="button"
                onClick={() => setWeeklyRateKg(p.rate)}
                className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                  weeklyRateKg === p.rate
                    ? 'border-emerald-500 bg-emerald-500/12'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
                }`}
              >
                <div className="text-xs font-semibold text-[var(--text-primary)]">{p.title}</div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{p.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Live calculated plan preview */}
        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/12 via-cyan-500/8 to-transparent p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-500">
            <Sparkles className="h-3.5 w-3.5" />
            你的初始科学方案预览
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-xl font-bold tabular-nums text-[var(--text-primary)]">
                {previewPlan.targetCalories}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">每日目标 kcal</div>
            </div>
            <div>
              <div className="text-xl font-bold tabular-nums text-cyan-500">
                {previewPlan.proteinG}g
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">每日蛋白目标</div>
            </div>
            <div>
              <div className="text-xl font-bold tabular-nums text-amber-500">
                {weeks ? `${weeks}周` : '维持'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {eta ? `预计 ${eta}` : '稳态塑形'}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            再看看示范
          </Button>
          <Button onClick={handleLaunch}>开启我的真实减脂旅程</Button>
        </div>
      </div>
    </Modal>
  );
}
