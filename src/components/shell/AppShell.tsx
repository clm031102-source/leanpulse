import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Command,
  Download,
  Flame,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  Scale,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Utensils,
} from 'lucide-react';
import type { AppTab } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { formatDisplayDateLocalized, getNavLabel, isEnglishLocale, tr } from '@/lib/i18n';
import { toLocalIsoDate } from '@/lib/date';
import { computeHabitStreakStats } from '@/lib/nutrition';
import { formatWeight } from '@/lib/units';
import { APP_VERSION, checkForAppUpdate } from '@/lib/appUpdater';
import { cn } from '@/lib/cn';

const NAV_ITEMS: { id: AppTab; icon: React.ElementType; highlight?: boolean }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'diary', icon: Utensils },
  { id: 'ai', icon: Bot, highlight: true },
  { id: 'trends', icon: BarChart3 },
  { id: 'habits', icon: Flame },
  { id: 'plan', icon: SlidersHorizontal },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const activeTab = useHealthStore((s) => s.activeTab);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const shiftSelectedDate = useHealthStore((s) => s.shiftSelectedDate);
  const theme = useHealthStore((s) => s.preferences.theme);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const setLocale = useHealthStore((s) => s.setLocale);
  const isEn = isEnglishLocale(locale);
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setWeightUnit = useHealthStore((s) => s.setWeightUnit);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);
  const showDemoBanner = useHealthStore((s) => s.preferences.showDemoBanner);
  const dismissDemoBanner = useHealthStore((s) => s.dismissDemoBanner);
  const setCommandPaletteOpen = useHealthStore((s) => s.setCommandPaletteOpen);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setOnboardingOpen = useHealthStore((s) => s.setOnboardingOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const profile = useHealthStore((s) => s.profile);
  const habits = useHealthStore((s) => s.habits);
  const habitCheckIns = useHealthStore((s) => s.habitCheckIns);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const streakFreezeDates = useHealthStore((s) => s.streakFreezeDates);
  const cloudSyncEnabled = useHealthStore((s) => s.cloudSyncEnabled);
  const cloudSyncStatus = useHealthStore((s) => s.cloudSyncStatus);
  const cloudSyncRev = useHealthStore((s) => s.cloudSyncRev);
  const triggerCloudSyncNow = useHealthStore((s) => s.triggerCloudSyncNow);
  const [updateAvailableTag, setUpdateAvailableTag] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = isEn ? 'en' : 'zh-CN';
  }, [isEn]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void checkForAppUpdate(APP_VERSION).then((res) => {
        if (active && res.ok && res.hasUpdate) {
          setUpdateAvailableTag(res.latestVersion);
        }
      });
    }, 2500);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const todayIso = toLocalIsoDate();
  const isToday = selectedDate === todayIso;
  const streak = computeHabitStreakStats(
    habits,
    habitCheckIns,
    foodLogs,
    waterLogs,
    streakFreezeDates,
    todayIso,
  );

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-5 backdrop-blur-xl md:sticky md:top-0 md:flex md:h-screen">
        {/* Brand */}
        <div className="flex items-center gap-3 px-2">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/25">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M3 13h4l2.5-6 4 10 2.5-4H21" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-[var(--text-primary)]">
                LeanPulse
              </span>
              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-500">
                {tr(locale, '轻律', 'OS')}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-muted)]">
              {tr(locale, '科学减脂 · 长期坚持 OS', 'Science-Backed Fat-Loss OS')}
            </p>
          </div>
        </div>

        {/* Streak Pill */}
        <div className="mt-5 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/10 via-cyan-500/5 to-transparent p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {tr(locale, '连续坚持', 'Active Streak')}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-500">
              <Flame className="h-3.5 w-3.5 fill-amber-500/30" />
              {streak.currentStreak} {tr(locale, '天', 'd')}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>
              {tr(locale, '30日达成率', '30d Rate')} {streak.completionRate30d}%
            </span>
            <span>
              {tr(locale, '豁免盾', 'Shields')} ×{streak.availableShields}
            </span>
          </div>
        </div>

        {/* Nav */}
        <nav className="mt-5 flex-1 space-y-1" aria-label={tr(locale, '主导航', 'Primary navigation')}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all',
                  active
                    ? 'bg-emerald-500/14 text-emerald-600 dark:text-emerald-300 shadow-xs'
                    : 'text-[var(--text-secondary)] hover:bg-slate-500/8 hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className={cn('h-4 w-4', active ? 'text-emerald-500' : 'opacity-75')} />
                <span>{getNavLabel(item.id, locale, false)}</span>
                {active && (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Quick Actions Footer */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
          <button
            onClick={() => setActiveTab('ai')}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-400 to-cyan-400 px-3.5 py-2.5 text-sm font-bold text-slate-950 shadow-sm shadow-emerald-500/25 transition hover:opacity-95 active:scale-[0.98]"
          >
            <Camera className="h-4 w-4" />
            {tr(locale, '多图识图 · AI 助手', 'AI Photo Coach')}
          </button>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setQuickFoodMeal('lunch')}
              className="lp-surface-2 flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-emerald-500/40"
            >
              <Plus className="h-3.5 w-3.5 text-emerald-500" />
              {tr(locale, '记一餐', 'Log Meal')}
            </button>
            <button
              onClick={() => setQuickWeighOpen(true)}
              className="lp-surface-2 flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-cyan-500/40"
            >
              <Scale className="h-3.5 w-3.5 text-cyan-500" />
              {tr(locale, '记体重', 'Weigh In')}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => (cloudSyncEnabled ? triggerCloudSyncNow() : setActiveTab('plan'))}
              title={
                cloudSyncEnabled
                  ? tr(locale, `点击立即双向同步 (当前 v${cloudSyncRev})`, `Sync now (v${cloudSyncRev})`)
                  : tr(locale, '配置端到端加密云同步口令', 'Set up E2EE Cloud Sync')
              }
              className={cn(
                'lp-surface-2 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition',
                cloudSyncEnabled
                  ? cloudSyncStatus === 'error'
                    ? 'border-amber-500/40 text-amber-500'
                    : 'border-emerald-500/35 text-emerald-600 dark:text-emerald-300'
                  : 'text-[var(--text-secondary)] hover:border-emerald-500/40 hover:text-[var(--text-primary)]',
              )}
            >
              {cloudSyncStatus === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-500" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-emerald-500" />
              )}
              <span>
                {cloudSyncEnabled
                  ? cloudSyncStatus === 'syncing'
                    ? tr(locale, '云端同步中...', 'Syncing...')
                    : cloudSyncStatus === 'error'
                      ? tr(locale, '云同步异常 · 点此重试', 'Sync Error · Retry')
                      : tr(locale, `云端已同步 · v${cloudSyncRev}`, `Cloud Synced · v${cloudSyncRev}`)
                  : tr(locale, '开启加密云同步', 'Enable Cloud Sync')}
              </span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIphoneGuideOpen(true)}
              className="lp-surface-2 relative flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
            >
              <Download className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                {updateAvailableTag
                  ? tr(locale, `更新 v${updateAvailableTag}`, `Update v${updateAvailableTag}`)
                  : tr(locale, `客户端 · v${APP_VERSION}`, `Apps · v${APP_VERSION}`)}
              </span>
              {updateAvailableTag && (
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
              )}
            </button>
            <button
              onClick={() => setCommandPaletteOpen(true)}
              title={tr(locale, '快捷命令面板 (Ctrl+K)', 'Command Palette (Ctrl+K)')}
              aria-label={tr(locale, '快捷命令面板', 'Command Palette')}
              className="lp-surface-2 flex cursor-pointer items-center gap-1 rounded-xl px-2.5 py-2 text-xs text-[var(--text-secondary)] transition hover:border-emerald-500/40"
            >
              <Command className="h-3.5 w-3.5" />
              <span>K</span>
            </button>
            <button
              onClick={toggleTheme}
              aria-label={tr(locale, '切换明暗主题', 'Toggle color theme')}
              className="lp-surface-2 flex cursor-pointer items-center justify-center rounded-xl p-2 text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
          <div className="flex items-center justify-between gap-1 px-1 pt-1 text-[11px] text-[var(--text-muted)]">
            <span className="truncate">
              {profile.name} · {tr(locale, '目标', 'Goal')} {formatWeight(profile.targetWeightKg, weightUnit)}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setLocale(isEn ? 'zh' : 'en')}
                aria-label={tr(locale, '切换中英双语界面', 'Switch language (中文 / EN)')}
                title={tr(locale, '切换界面语言 (快捷键 L)', 'Toggle 中文 / EN (Key L)')}
                className="cursor-pointer rounded-md bg-slate-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:bg-cyan-500/20 hover:text-cyan-500"
              >
                {isEn ? '中' : 'EN'}
              </button>
              <div className="flex gap-0.5 rounded-md bg-slate-500/10 p-0.5 text-[10px]">
                {(['kg', 'jin', 'lbs'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setWeightUnit(u)}
                    className={`cursor-pointer rounded px-1.5 py-0.5 font-semibold transition ${
                      weightUnit === u
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {u === 'jin' ? '斤' : u}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 md:pb-8">
        {/* Top Bar with Day Navigator */}
        <header className="safe-top sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/82 px-4 pb-3 backdrop-blur-xl md:px-7">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            {/* Mobile Brand */}
            <div className="flex items-center gap-2 md:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M3 13h4l2.5-6 4 10 2.5-4H21" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {tr(locale, 'LeanPulse 轻律', 'LeanPulse')}
              </span>
            </div>

            {/* Day Navigator */}
            <div className="flex max-w-full items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 py-1 sm:gap-1.5 sm:px-1.5">
              <button
                onClick={() => shiftSelectedDate(-1)}
                aria-label={tr(locale, '前一天', 'Previous day')}
                className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-slate-500/10 hover:text-[var(--text-primary)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 items-center gap-1.5 px-1.5 text-xs font-medium text-[var(--text-primary)] sm:px-2 sm:text-sm">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                <span className="truncate whitespace-nowrap tabular-nums">
                  {formatDisplayDateLocalized(selectedDate, todayIso, locale)}
                </span>
              </div>
              <button
                onClick={() => shiftSelectedDate(1)}
                aria-label={tr(locale, '后一天', 'Next day')}
                className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-slate-500/10 hover:text-[var(--text-primary)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {!isToday && (
                <button
                  onClick={() => setSelectedDate(todayIso)}
                  className="ml-0.5 shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25"
                >
                  {tr(locale, '回今天', 'Today')}
                </button>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setActiveTab('ai')}
                className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 shadow-xs transition hover:opacity-95 sm:gap-1.5 sm:px-3"
              >
                <Camera className="h-3.5 w-3.5" />
                {tr(locale, 'AI 识图', 'AI Scan')}
              </button>
              <button
                onClick={() => setQuickWeighOpen(true)}
                className="lp-surface-2 inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] transition hover:border-cyan-500/40 sm:gap-1.5 sm:px-3 md:hidden"
              >
                <Scale className="h-3.5 w-3.5 text-cyan-500" />
                {tr(locale, '称重', 'Weigh')}
              </button>
              <button
                onClick={() => setCommandPaletteOpen(true)}
                className="lp-surface-2 hidden cursor-pointer items-center gap-2 rounded-xl px-3 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-emerald-500/40 md:inline-flex"
              >
                <span>{tr(locale, '快捷搜索 / 记一笔', 'Quick Search / Log')}</span>
                <kbd className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px]">
                  Ctrl K
                </kbd>
              </button>
              <button
                onClick={() => setLocale(isEn ? 'zh' : 'en')}
                aria-label={tr(locale, '切换语言', 'Toggle Language')}
                className="lp-surface-2 inline-flex cursor-pointer items-center justify-center rounded-xl px-2 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] sm:py-2 md:hidden"
              >
                {isEn ? '中' : 'EN'}
              </button>
              <button
                onClick={() => (cloudSyncEnabled ? triggerCloudSyncNow() : setActiveTab('plan'))}
                aria-label={tr(locale, '云端加密同步', 'Cloud Sync')}
                title={
                  cloudSyncEnabled
                    ? tr(locale, `云端已同步 v${cloudSyncRev}（点击立即同步）`, `Synced v${cloudSyncRev}`)
                    : tr(locale, '开启云端加密同步', 'Enable Cloud Sync')
                }
                className="lp-surface-2 relative inline-flex cursor-pointer items-center justify-center rounded-xl p-1.5 text-[var(--text-secondary)] sm:p-2 md:hidden"
              >
                {cloudSyncStatus === 'syncing' ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-emerald-500" />
                ) : (
                  <Cloud className={cn('h-4 w-4', cloudSyncEnabled ? 'text-emerald-500' : 'text-[var(--text-muted)]')} />
                )}
                {cloudSyncEnabled && cloudSyncStatus === 'synced' && (
                  <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
              <button
                onClick={() => setIphoneGuideOpen(true)}
                aria-label={tr(locale, '检查更新与多端下载', 'Updates & Downloads')}
                title={tr(locale, '检查更新与多端下载', 'Updates & Downloads')}
                className="lp-surface-2 relative inline-flex cursor-pointer items-center justify-center rounded-xl p-1.5 text-[var(--text-secondary)] sm:p-2 md:hidden"
              >
                <Download className="h-4 w-4 text-emerald-500" />
                {updateAvailableTag && (
                  <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-400" />
                )}
              </button>
              <button
                onClick={toggleTheme}
                aria-label={tr(locale, '切换主题', 'Toggle theme')}
                className="lp-surface-2 inline-flex cursor-pointer items-center justify-center rounded-xl p-1.5 text-[var(--text-secondary)] sm:p-2 md:hidden"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Optional Demo Showcase Banner */}
        {showDemoBanner && (
          <div className="mx-auto w-full max-w-7xl px-4 pt-3 md:px-7">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/25 bg-gradient-to-r from-emerald-500/12 via-cyan-500/8 to-transparent px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <Sparkles className="h-4 w-4 shrink-0 text-emerald-500" />
                <span>
                  {isEn ? (
                    <>
                      Exploring an <strong>84-day realistic fat-loss demo profile</strong> — preview Adaptive TDEE, EMA trend smoothing, and the 24-week heatmap.
                    </>
                  ) : (
                    <>
                      当前展示 <strong>84 天真实感减脂示范档案</strong>，便于立即体验自适应 TDEE、EMA 体重平滑与 24 周热力森林。
                    </>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setActiveTab('plan')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/12 px-2.5 py-1 text-xs font-semibold text-cyan-600 transition hover:bg-cyan-500/20 dark:text-cyan-300"
                >
                  <Cloud className="h-3.5 w-3.5" />
                  {tr(locale, '已有口令？云端同步', 'Cloud Sync')}
                </button>
                <button
                  onClick={() => setOnboardingOpen(true)}
                  className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                >
                  {tr(locale, '创建我的个人档案', 'Start My Profile')}
                </button>
                <button
                  onClick={dismissDemoBanner}
                  className="cursor-pointer rounded-lg px-2 py-1 text-xs text-[var(--text-secondary)] hover:bg-slate-500/10"
                >
                  {tr(locale, '继续体验', 'Keep Exploring')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Page Container */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-7 md:py-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (6 crisp thumb-reachable tabs with highlighted AI Coach) */}
      <nav
        aria-label={tr(locale, '移动端导航', 'Mobile navigation')}
        className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-1.5 pt-1.5 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-6 gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition',
                  active
                    ? 'text-emerald-500'
                    : item.highlight
                      ? 'text-cyan-500'
                      : 'text-[var(--text-muted)]',
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="whitespace-nowrap">{getNavLabel(item.id, locale, true)}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
