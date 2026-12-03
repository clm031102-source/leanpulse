import { useMemo, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  Award,
  Check,
  Copy,
  Flame,
  Image as ImageIcon,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react';
import { PosterPreviewModal } from '@/components/modals/PosterPreviewModal';
import { HabitAdherenceCard } from '@/components/habits/HabitAdherenceCard';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';
import {
  calculateDailyTargetPlan,
  computeHabitStreakStats,
  computeWeightTrendSeries,
} from '@/lib/nutrition';
import { addDaysIso, formatShortDateZh, toLocalIsoDate } from '@/lib/date';
import type { HabitCategory } from '@/types/health';
import { Badge, Button, Card, ProgressBar } from '@/components/ui/Primitives';

type HeatmapMode = 'overall' | 'calories' | 'protein' | 'water';

const HABIT_COLORS = ['#10b981', '#06b6d4', '#f59e0b', '#8b5cf6', '#ec4899', '#3b82f6'];

export function HabitsView() {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const profile = useHealthStore((s) => s.profile);
  const habits = useHealthStore((s) => s.habits);
  const habitCheckIns = useHealthStore((s) => s.habitCheckIns);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const streakFreezeDates = useHealthStore((s) => s.streakFreezeDates);

  const toggleHabitCheckIn = useHealthStore((s) => s.toggleHabitCheckIn);
  const addHabit = useHealthStore((s) => s.addHabit);
  const deleteHabit = useHealthStore((s) => s.deleteHabit);
  const activateStreakFreeze = useHealthStore((s) => s.activateStreakFreeze);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const showToast = useHealthStore((s) => s.showToast);

  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('overall');
  const [hoveredCell, setHoveredCell] = useState<{ date: string; score: number; detail: string } | null>(null);
  const [newHabitName, setNewHabitName] = useState('');
  const [newHabitDesc, setNewHabitDesc] = useState('');
  const [newHabitTarget, setNewHabitTarget] = useState(5);
  const [newHabitCategory, setNewHabitCategory] = useState<HabitCategory>('nutrition');
  const [posterOpen, setPosterOpen] = useState(false);

  const todayIso = toLocalIsoDate();
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const weightSeries = useMemo(() => computeWeightTrendSeries(weightLogs), [weightLogs]);
  const currentWeightKg = weightSeries[weightSeries.length - 1]?.trendKg ?? profile.startWeightKg;

  const streak = useMemo(
    () =>
      computeHabitStreakStats(
        habits,
        habitCheckIns,
        foodLogs,
        waterLogs,
        streakFreezeDates,
        todayIso,
      ),
    [habits, habitCheckIns, foodLogs, waterLogs, streakFreezeDates, todayIso],
  );

  // Build 24 weeks (168 days) square heatmap grid ending on todayIso
  const HEATMAP_WEEKS = 24;
  const heatmapDays = useMemo(() => {
    const foodByDate = new Map<string, { kcal: number; protein: number }>();
    for (const f of foodLogs) {
      const prev = foodByDate.get(f.date) ?? { kcal: 0, protein: 0 };
      prev.kcal += f.calories;
      prev.protein += f.protein;
      foodByDate.set(f.date, prev);
    }
    const waterByDate = new Map<string, number>();
    for (const w of waterLogs) {
      waterByDate.set(w.date, (waterByDate.get(w.date) ?? 0) + w.amountMl);
    }

    const totalCells = HEATMAP_WEEKS * 7; // 24 columns x 7 rows
    const cells = [];
    for (let i = totalCells - 1; i >= 0; i--) {
      const date = addDaysIso(todayIso, -i);
      const checkedCount = (habitCheckIns[date] ?? []).filter((id) =>
        activeHabits.some((h) => h.id === id),
      ).length;
      const food = foodByDate.get(date) ?? { kcal: 0, protein: 0 };
      const water = waterByDate.get(date) ?? 0;
      const plan = calculateDailyTargetPlan(profile, currentWeightKg, date, 0);
      const frozen = streakFreezeDates.includes(date);

      let level = 0; // 0..4
      let detail = '';

      if (heatmapMode === 'overall') {
        const ratio = activeHabits.length > 0 ? checkedCount / activeHabits.length : 0;
        level = frozen ? 2 : ratio === 0 ? 0 : ratio < 0.35 ? 1 : ratio < 0.65 ? 2 : ratio < 0.9 ? 3 : 4;
        detail = frozen
          ? '已使用弹性豁免盾保护连胜'
          : `完成 ${checkedCount}/${activeHabits.length} 项微习惯`;
      } else if (heatmapMode === 'calories') {
        if (food.kcal > 0) {
          const dev = Math.abs(1 - food.kcal / plan.targetCalories);
          level = dev <= 0.1 ? 4 : dev <= 0.2 ? 3 : dev <= 0.35 ? 2 : 1;
        }
        detail = food.kcal > 0 ? `摄入 ${Math.round(food.kcal)} / ${plan.targetCalories} kcal` : '未记录饮食';
      } else if (heatmapMode === 'protein') {
        const r = food.protein / Math.max(1, plan.proteinG);
        level = r === 0 ? 0 : r < 0.5 ? 1 : r < 0.75 ? 2 : r < 0.95 ? 3 : 4;
        detail = `蛋白质 ${Math.round(food.protein)} / ${plan.proteinG} g`;
      } else {
        const r = water / Math.max(1, profile.waterTargetMl);
        level = r === 0 ? 0 : r < 0.4 ? 1 : r < 0.7 ? 2 : r < 0.95 ? 3 : 4;
        detail = `饮水 ${water} / ${profile.waterTargetMl} ml`;
      }

      cells.push({ date, level, detail, frozen });
    }
    return cells;
  }, [
    todayIso,
    foodLogs,
    waterLogs,
    habitCheckIns,
    activeHabits,
    profile,
    currentWeightKg,
    streakFreezeDates,
    heatmapMode,
  ]);

  // Achievements computed from live state
  const achievements = useMemo(() => {
    const totalLost = Math.max(0, profile.startWeightKg - currentWeightKg);
    const loggedDays = new Set(foodLogs.map((f) => f.date)).size;
    const totalWorkouts = exerciseLogs.length;
    const waterGoalDays = (() => {
      const m = new Map<string, number>();
      waterLogs.forEach((w) => m.set(w.date, (m.get(w.date) ?? 0) + w.amountMl));
      return [...m.values()].filter((v) => v >= profile.waterTargetMl * 0.9).length;
    })();

    return [
      {
        id: 'ach-streak-7',
        title: '七日节律点火',
        desc: '连续坚持打卡 7 天',
        current: Math.min(7, streak.bestStreak),
        target: 7,
        unit: '天',
      },
      {
        id: 'ach-streak-21',
        title: '21 天习惯养成',
        desc: '连续坚持 21 天形成自动化节律',
        current: Math.min(21, streak.bestStreak),
        target: 21,
        unit: '天',
      },
      {
        id: 'ach-loss-1',
        title: '初见锋芒 -1kg',
        desc: 'EMA 趋势体重累计下降 1.0 kg',
        current: Number(Math.min(1, totalLost).toFixed(1)),
        target: 1,
        unit: 'kg',
      },
      {
        id: 'ach-loss-3',
        title: '衣码松一格 -3kg',
        desc: 'EMA 趋势体重累计下降 3.0 kg',
        current: Number(Math.min(3, totalLost).toFixed(1)),
        target: 3,
        unit: 'kg',
      },
      {
        id: 'ach-food-14',
        title: '热量觉察大师',
        desc: '累计记录 14 天饮食日记',
        current: Math.min(14, loggedDays),
        target: 14,
        unit: '天',
      },
      {
        id: 'ach-workout-12',
        title: '燃脂引擎 ×12',
        desc: '累计完成 12 次有效训练',
        current: Math.min(12, totalWorkouts),
        target: 12,
        unit: '次',
      },
      {
        id: 'ach-water-15',
        title: '水润代谢达人',
        desc: '累计 15 天喝够每日目标水量',
        current: Math.min(15, waterGoalDays),
        target: 15,
        unit: '天',
      },
      {
        id: 'ach-loss-5',
        title: '蜕变里程碑 -5kg',
        desc: 'EMA 趋势体重累计下降 5.0 kg',
        current: Number(Math.min(5, totalLost).toFixed(1)),
        target: 5,
        unit: 'kg',
      },
    ];
  }, [profile.startWeightKg, profile.waterTargetMl, currentWeightKg, foodLogs, exerciseLogs, waterLogs, streak.bestStreak]);

  // Weekly Auto Review Summary
  const weeklyReview = useMemo(() => {
    const dates = Array.from({ length: 7 }, (_, i) => addDaysIso(todayIso, -i));
    const dateSet = new Set(dates);
    const weekFoods = foodLogs.filter((f) => dateSet.has(f.date));
    const loggedFoodDays = new Set(weekFoods.map((f) => f.date)).size;
    const avgKcal = loggedFoodDays > 0 ? Math.round(weekFoods.reduce((s, f) => s + f.calories, 0) / loggedFoodDays) : 0;
    const avgProtein =
      loggedFoodDays > 0 ? Math.round(weekFoods.reduce((s, f) => s + f.protein, 0) / loggedFoodDays) : 0;
    const weekWorkouts = exerciseLogs.filter((e) => dateSet.has(e.date)).length;
    const trendDelta =
      weightSeries.length >= 2
        ? Number(
            (
              weightSeries[weightSeries.length - 1].trendKg -
              weightSeries[Math.max(0, weightSeries.length - 7)].trendKg
            ).toFixed(2),
          )
        : 0;

    return { avgKcal, avgProtein, weekWorkouts, trendDelta, loggedFoodDays };
  }, [todayIso, foodLogs, exerciseLogs, weightSeries]);

  const handleAddHabit = () => {
    if (!newHabitName.trim()) return;
    addHabit({
      name: newHabitName.trim(),
      description: newHabitDesc.trim() || '每周稳定执行，积少成多',
      category: newHabitCategory,
      color: HABIT_COLORS[habits.length % HABIT_COLORS.length],
      targetPerWeek: newHabitTarget,
    });
    setNewHabitName('');
    setNewHabitDesc('');
  };

  const handleCopyWeeklyReport = async () => {
    const text = [
      `【LeanPulse 轻律 · 减脂周报 (${todayIso})】`,
      `• 当前连续坚持：${streak.currentStreak} 天（30日达成率 ${streak.completionRate30d}%）`,
      `• 近7日 EMA 趋势体重变化：${weeklyReview.trendDelta > 0 ? '+' : ''}${weeklyReview.trendDelta} kg`,
      `• 日均摄入：${weeklyReview.avgKcal} kcal | 日均蛋白：${weeklyReview.avgProtein} g`,
      `• 本周训练：${weeklyReview.weekWorkouts} 次 | 已解锁勋章：${achievements.filter((a) => a.current >= a.target).length}/${achievements.length}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast('周报卡片文案已复制到剪贴板，快去分享打卡吧！');
    } catch {
      showToast('周报已生成（浏览器限制剪贴板访问，可手动截屏分享）');
    }
  };

  const selectedChecked = habitCheckIns[selectedDate] ?? [];

  const levelBg = (lvl: number, frozen: boolean) => {
    if (frozen) return 'bg-cyan-400/70 ring-1 ring-cyan-300/60';
    switch (lvl) {
      case 1:
        return 'bg-emerald-500/25';
      case 2:
        return 'bg-emerald-500/45';
      case 3:
        return 'bg-emerald-500/75';
      case 4:
        return 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.45)]';
      default:
        return 'bg-slate-200/80 dark:bg-slate-800/85';
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Persistence KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{tr(locale, '当前连续坚持', 'Current Streak')}</span>
            <Flame className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
            {streak.currentStreak}{' '}
            <span className="text-xs font-normal text-[var(--text-muted)]">
              {tr(locale, '天', 'days')}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            {tr(locale, `历史最佳 ${streak.bestStreak} 天`, `Best streak ${streak.bestStreak}d`)}
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{tr(locale, '30 日坚持度', '30d Adherence')}</span>
            <Sparkles className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-500">
            {streak.completionRate30d}%
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            高于 80% 即进入稳定瘦身区
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>弹性豁免盾</span>
            <Shield className="h-4 w-4 text-cyan-500" />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="whitespace-nowrap text-2xl font-extrabold tabular-nums text-cyan-500">
              {streak.availableShields} <span className="text-xs font-normal text-[var(--text-muted)]">枚</span>
            </span>
            {streak.availableShields > 0 && (
              <Button
                size="sm"
                variant="subtle"
                onClick={() => activateStreakFreeze(addDaysIso(todayIso, -1))}
              >
                守护昨日
              </Button>
            )}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            每坚持 7 天获赠 1 枚，聚餐不断档
          </div>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>已解锁里程碑</span>
            <Trophy className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-[var(--text-primary)]">
            {achievements.filter((a) => a.current >= a.target).length} / {achievements.length}
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
            每个小台阶都值得庆祝
          </div>
        </Card>
      </div>

      {/* 16-Week GitHub-Style Consistency Heatmap */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold text-[var(--text-primary)]">
              24 周坚持热力森林 (Half-Year Heatmap)
            </h1>
            <p className="text-xs text-[var(--text-secondary)]">
              把每一天的微小行动可视化成绿色森林 · 点击任意方块可直接跳转查看当日详情
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-500/10 p-1 text-xs">
            {(
              [
                { id: 'overall', label: '综合微习惯' },
                { id: 'calories', label: '热量控卡' },
                { id: 'protein', label: '蛋白达标' },
                { id: 'water', label: '饮水充足' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setHeatmapMode(m.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition ${
                  heatmapMode === m.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Heatmap Grid: crisp square 24 columns x 7 rows with weekday & month axes */}
        <div className="mt-4 overflow-x-auto pb-1">
          <div className="min-w-[660px]">
            {/* Month markers row */}
            <div className="mb-1.5 ml-8 grid grid-cols-24 gap-1.5 text-[10px] text-[var(--text-muted)]">
              {Array.from({ length: HEATMAP_WEEKS }, (_, colIdx) => {
                const cell = heatmapDays[colIdx * 7];
                const prevCell = colIdx > 0 ? heatmapDays[(colIdx - 1) * 7] : null;
                const month = cell ? Number(cell.date.slice(5, 7)) : null;
                const prevMonth = prevCell ? Number(prevCell.date.slice(5, 7)) : null;
                const showMonth = colIdx === 0 || month !== prevMonth;
                return (
                  <span key={colIdx} className="whitespace-nowrap text-left">
                    {showMonth && month ? `${month}月` : ''}
                  </span>
                );
              })}
            </div>
            <div className="flex gap-2">
              {/* Weekday labels */}
              <div className="grid w-6 shrink-0 grid-rows-7 gap-1.5 text-[10px] text-[var(--text-muted)]">
                {['一', '', '三', '', '五', '', '日'].map((lbl, idx) => (
                  <span key={idx} className="flex items-center justify-end pr-0.5">
                    {lbl}
                  </span>
                ))}
              </div>
              {/* 24x7 crisp rounded squares filling desktop card width */}
              <div className="grid flex-1 grid-flow-col grid-cols-24 grid-rows-7 gap-1.5">
                {heatmapDays.map((cell) => (
                  <button
                    key={cell.date}
                    type="button"
                    onMouseEnter={() =>
                      setHoveredCell({ date: cell.date, score: cell.level, detail: cell.detail })
                    }
                    onFocus={() =>
                      setHoveredCell({ date: cell.date, score: cell.level, detail: cell.detail })
                    }
                    onClick={() => {
                      setSelectedDate(cell.date);
                      showToast(`已切换到 ${cell.date}：${cell.detail}`);
                    }}
                    aria-label={`${cell.date} ${cell.detail}`}
                    className={`aspect-square w-full cursor-pointer rounded-[5px] transition-transform hover:scale-115 ${levelBg(
                      cell.level,
                      cell.frozen,
                    )} ${cell.date === selectedDate ? 'ring-2 ring-white dark:ring-emerald-200' : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <div>
            {hoveredCell ? (
              <span>
                <strong className="text-[var(--text-primary)]">
                  {formatShortDateZh(hoveredCell.date)}
                </strong>{' '}
                · {hoveredCell.detail}
              </span>
            ) : (
              <span>悬停任意小格查看当日详情</span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <span>少</span>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <span key={lvl} className={`h-3 w-3 rounded-[3px] ${levelBg(lvl, false)}`} />
            ))}
            <span>多</span>
            <span className="ml-2 inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-[3px] bg-cyan-400/70" />
              豁免盾
            </span>
          </div>
        </div>
      </Card>

      {/* Habits Manager + Weekly Coach Review Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            微习惯清单管理 ({selectedDate})
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            用低阻力小习惯替代“意志力硬扛”，支持自定义每周频次
          </p>

          <div className="mt-4 space-y-2">
            {activeHabits.map((h) => {
              const done = selectedChecked.includes(h.id);
              return (
                <div
                  key={h.id}
                  className="lp-surface-2 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      const checked = toggleHabitCheckIn(selectedDate, h.id);
                      if (checked && selectedChecked.length + 1 === activeHabits.length) {
                        try {
                          confetti({ particleCount: 45, spread: 55, origin: { y: 0.7 } });
                        } catch {
                          // ignore
                        }
                      }
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        done
                          ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                          : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text-primary)]">{h.name}</div>
                      <div className="truncate text-[11px] text-[var(--text-muted)]">
                        {h.description}
                      </div>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone="neutral">{h.targetPerWeek}天/周</Badge>
                    <button
                      type="button"
                      onClick={() => deleteHabit(h.id)}
                      aria-label={`删除习惯 ${h.name}`}
                      className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-orange-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add new habit */}
          <div className="mt-4 rounded-2xl border border-dashed border-[var(--border-strong)] p-3.5">
            <div className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
              新增专属微习惯
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
              <input
                value={newHabitName}
                onChange={(e) => setNewHabitName(e.target.value)}
                placeholder="习惯名称，如：晚饭后散步20分钟"
                className="lp-surface-2 rounded-xl px-3 py-2 text-xs sm:col-span-5"
              />
              <input
                value={newHabitDesc}
                onChange={(e) => setNewHabitDesc(e.target.value)}
                placeholder="简短说明（选填）"
                className="lp-surface-2 rounded-xl px-3 py-2 text-xs sm:col-span-4"
              />
              <select
                value={newHabitCategory}
                onChange={(e) => setNewHabitCategory(e.target.value as HabitCategory)}
                className="lp-surface-2 rounded-xl px-2 py-2 text-xs sm:col-span-3"
              >
                <option value="nutrition">饮食控糖</option>
                <option value="movement">日常活动</option>
                <option value="hydration">科学饮水</option>
                <option value="recovery">睡眠恢复</option>
                <option value="mindfulness">记录觉察</option>
              </select>
            </div>
            <div className="mt-2.5 flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                每周目标天数：
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={newHabitTarget}
                  onChange={(e) =>
                    setNewHabitTarget(Math.max(1, Math.min(7, Number(e.target.value) || 5)))
                  }
                  className="lp-surface-2 w-14 rounded-lg px-2 py-1 text-center tabular-nums"
                />
              </label>
              <Button size="sm" onClick={handleAddHabit} disabled={!newHabitName.trim()}>
                <Plus className="h-3.5 w-3.5" />
                添加习惯
              </Button>
            </div>
          </div>
        </Card>

        {/* Weekly Coach Review Card */}
        <Card className="flex flex-col justify-between border-emerald-500/25 bg-gradient-to-br from-emerald-500/10 via-cyan-500/5 to-transparent lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-emerald-500" />
                <h2 className="text-base font-bold text-[var(--text-primary)]">本周减脂复盘卡片</h2>
              </div>
              <Badge tone="emerald">近 7 天</Badge>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="lp-surface-2 rounded-xl p-3">
                <div className="text-[11px] text-[var(--text-muted)]">趋势体重变化</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-emerald-500">
                  {weeklyReview.trendDelta > 0 ? `+${weeklyReview.trendDelta}` : weeklyReview.trendDelta} kg
                </div>
              </div>
              <div className="lp-surface-2 rounded-xl p-3">
                <div className="text-[11px] text-[var(--text-muted)]">有效训练次数</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {weeklyReview.weekWorkouts} 次
                </div>
              </div>
              <div className="lp-surface-2 rounded-xl p-3">
                <div className="text-[11px] text-[var(--text-muted)]">日均热量摄入</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
                  {weeklyReview.avgKcal} <span className="text-xs font-normal">kcal</span>
                </div>
              </div>
              <div className="lp-surface-2 rounded-xl p-3">
                <div className="text-[11px] text-[var(--text-muted)]">日均蛋白质</div>
                <div className="mt-1 text-xl font-extrabold tabular-nums text-cyan-500">
                  {weeklyReview.avgProtein} <span className="text-xs font-normal">g</span>
                </div>
              </div>
            </div>

            <div className="lp-surface-2 mt-4 rounded-xl p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">下周微调建议：</strong>
              {weeklyReview.trendDelta <= -0.25
                ? '减脂速率处于黄金舒适区！继续守住优质蛋白质摄入，不必进一步削减热量。'
                : '体重趋势偏平稳，建议优先把日均步数提升 1,500 步或减少液态饮品热量，温和拉开缺口。'}
            </div>

            {/* 7-day habit completion mini bars */}
            <div className="lp-surface-2 mt-4 rounded-xl p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>近 7 日微习惯完成率</span>
                <span className="tabular-nums text-emerald-500">
                  已录饮食 {weeklyReview.loggedFoodDays}/7 天
                </span>
              </div>
              <div className="grid grid-cols-7 items-end gap-2 pt-1">
                {Array.from({ length: 7 }, (_, i) => {
                  const d = addDaysIso(todayIso, -(6 - i));
                  const done = (habitCheckIns[d] ?? []).filter((id) =>
                    activeHabits.some((h) => h.id === id),
                  ).length;
                  const pct = activeHabits.length > 0 ? Math.round((done / activeHabits.length) * 100) : 0;
                  return (
                    <div key={d} className="flex flex-col items-center gap-1">
                      <div className="flex h-14 w-full items-end rounded-md bg-slate-500/10 p-0.5">
                        <div
                          className="w-full rounded-sm bg-gradient-to-t from-emerald-500 to-cyan-400 transition-all"
                          style={{ height: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                      <span className="text-[10px] tabular-nums text-[var(--text-muted)]">
                        {d.slice(8)}日
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Button
              variant="primary"
              className="w-full"
              onClick={() => setPosterOpen(true)}
            >
              <ImageIcon className="h-4 w-4" />
              预览 / 导出打卡海报
            </Button>
            <Button className="w-full" variant="subtle" onClick={handleCopyWeeklyReport}>
              <Copy className="h-4 w-4" />
              复制周报文案
            </Button>
          </div>
        </Card>
      </div>

      {/* 8-Week Habit Adherence Trend & Per-Habit Consistency Leaderboard */}
      <HabitAdherenceCard
        habits={habits}
        habitCheckIns={habitCheckIns}
        referenceDateIso={todayIso}
      />

      {/* Achievement Wall */}
      <Card>
        <h2 className="text-base font-bold text-[var(--text-primary)]">减脂里程碑勋章墙</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          每达成一个小里程碑自动点亮，让减脂过程充满正反馈
        </p>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {achievements.map((a) => {
            const unlocked = a.current >= a.target;
            return (
              <div
                key={a.id}
                className={`rounded-2xl border p-3.5 transition ${
                  unlocked
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] opacity-80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[var(--text-primary)]">{a.title}</span>
                  <Badge tone={unlocked ? 'emerald' : 'neutral'}>
                    {unlocked ? '已点亮' : '进行中'}
                  </Badge>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">{a.desc}</p>
                <div className="mt-3">
                  <ProgressBar
                    value={a.current}
                    max={a.target}
                    colorClass={unlocked ? 'bg-emerald-500' : 'bg-cyan-500/70'}
                    heightClass="h-1.5"
                  />
                  <div className="mt-1 text-right text-[11px] tabular-nums text-[var(--text-secondary)]">
                    {a.current} / {a.target} {a.unit}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <PosterPreviewModal
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        data={{
          userName: profile.name,
          dateRangeLabel: todayIso,
          currentStreak: streak.currentStreak,
          completionRate30d: streak.completionRate30d,
          totalLostKg: Number((profile.startWeightKg - currentWeightKg).toFixed(1)),
          currentWeightKg,
          weeklyTrendDeltaKg: weeklyReview.trendDelta,
          avgKcal: weeklyReview.avgKcal,
          avgProtein: weeklyReview.avgProtein,
          workoutsThisWeek: weeklyReview.weekWorkouts,
          unlockedBadges: achievements.filter((a) => a.current >= a.target).length,
          totalBadges: achievements.length,
          trendPoints: weightSeries.map((w) => w.trendKg),
        }}
        onDownloaded={() => showToast('高清减脂打卡海报 PNG 已生成并下载！')}
      />
    </div>
  );
}
