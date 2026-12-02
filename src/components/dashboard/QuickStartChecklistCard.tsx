import { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Circle,
  Droplets,
  Rocket,
  Scale,
  Utensils,
  X,
} from 'lucide-react';
import { loadAiConfig } from '@/lib/aiScreenshotImport';
import { useHealthStore } from '@/store/useHealthStore';
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives';

const DISMISS_STORAGE_KEY = 'leanpulse-quickstart-dismissed-v1';

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Day-1 New-User Quick-Start Checklist.
 * Automatically surfaces on fresh personal profiles (!showDemoBanner) to remove Day-1 empty-screen friction.
 */
export function QuickStartChecklistCard() {
  const showDemoBanner = useHealthStore((s) => s.preferences.showDemoBanner);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const addWater = useHealthStore((s) => s.addWater);

  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());

  // Only show for personal profiles (not demo mode) and while user hasn't dismissed it
  // Also auto-hide for mature profiles that already have 5+ logged days of food
  const distinctFoodDays = new Set(foodLogs.map((f) => f.date)).size;
  if (showDemoBanner || dismissed || distinctFoodDays >= 5) {
    return null;
  }

  const aiConfigured = Boolean(loadAiConfig().apiKey.trim());
  const hasFood = foodLogs.length > 0;
  const hasWeight = weightLogs.length > 0;
  const hasWater = waterLogs.length > 0;

  const steps = [
    {
      id: 'ai',
      title: '配置 DeepSeek AI 拍照助手',
      desc: '填入本机 Key 后可多选包装/电子秤照自动算卡填表',
      done: aiConfigured,
      cta: '去配置 Key',
      icon: Bot,
      onClick: () => setActiveTab('ai'),
    },
    {
      id: 'food',
      title: '记下第 1 笔饮食',
      desc: '支持「一句话速记」、食物库勾选或 AI 识图一键入账',
      done: hasFood,
      cta: '记一餐',
      icon: Utensils,
      onClick: () => setQuickFoodMeal('lunch'),
    },
    {
      id: 'weight',
      title: '记录初始晨起体重',
      desc: '作为 EMA 趋势平滑与 21 天自适应 TDEE 校准起点',
      done: hasWeight,
      cta: '记体重',
      icon: Scale,
      onClick: () => setQuickWeighOpen(true),
    },
    {
      id: 'water',
      title: '完成今日第 1 杯补水',
      desc: '足量饮水可明显降低早晚水分波动，让减脂曲线更稳',
      done: hasWater,
      cta: '+250ml',
      icon: Droplets,
      onClick: () => addWater(selectedDate, 250),
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const allDone = completedCount === steps.length;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <Card className="border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-cyan-500/5 to-transparent">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
            <Rocket className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {allDone ? '🎉 首日启航清单已全部完成！' : '首日 2 分钟快速上手清单'}
              </h2>
              <Badge tone={allDone ? 'emerald' : 'cyan'}>
                已完成 {completedCount} / {steps.length}
              </Badge>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {allDone
                ? '你的减脂系统已正式运转，后续每天只需 30 秒拍餐称重即可。'
                : '按顺序点亮下面 4 步，立即跑通你的专属科学减脂闭环'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="隐藏首日引导清单"
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] transition hover:bg-slate-500/10 hover:text-[var(--text-primary)]"
        >
          <span>{allDone ? '收起' : '隐藏引导'}</span>
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3">
        <ProgressBar value={completedCount} max={steps.length} heightClass="h-1.5" />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => {
          const Icon = step.icon;
          return (
            <div
              key={step.id}
              className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 text-xs transition ${
                step.done
                  ? 'border-emerald-500/30 bg-emerald-500/8'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        step.done ? 'text-emerald-500' : 'text-cyan-500'
                      }`}
                    />
                    {step.title}
                  </span>
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  {step.desc}
                </p>
              </div>

              {!step.done && (
                <Button size="sm" variant="subtle" className="w-full" onClick={step.onClick}>
                  {step.cta}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
