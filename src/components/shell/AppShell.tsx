import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CookingPot,
  Download,
  LineChart,
  Moon,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkle,
  Sun,
  SunMedium,
  Sprout,
  UserRound,
  X,
} from 'lucide-react';
import type { AppTab } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { askForPhotos } from '@/store/usePhotos';
import { sampleDay } from '@/data/demoSeed';
import { dayWord, getNavLabel, isEnglishLocale, tr } from '@/lib/i18n';
import { diffDaysIso, formatShortDateZh, parseIsoDate } from '@/lib/date';
import { noStreakLabel } from '@/lib/labels';
import { WhatsNewNotice } from '@/components/shell/WhatsNew';
import { APP_VERSION, checkForAppUpdate } from '@/lib/appUpdater';
import { cn } from '@/lib/cn';
import { reveal } from '@/lib/reveal';
import { useSaveFile } from '@/lib/useSaveFile';
import { useStreak } from '@/lib/useStreak';
import { storageBlocked } from '@/lib/vaultStorage';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';

const NAV: { id: AppTab; icon: React.ElementType }[] = [
  { id: 'dashboard', icon: SunMedium },
  { id: 'diary', icon: CookingPot },
  { id: 'ai', icon: Sparkle },
  { id: 'trends', icon: LineChart },
  { id: 'habits', icon: Sprout },
  { id: 'plan', icon: SlidersHorizontal },
];

const WEEK_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function DayHeading({ today }: { today: string }) {
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const selected = useHealthStore((s) => s.selectedDate);
  const shift = useHealthStore((s) => s.shiftSelectedDate);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const onHome = useHealthStore((s) => s.activeTab === 'dashboard');
  const cueHome = useHealthStore((s) => s.cueHome);
  const diff = diffDaysIso(today, selected);
  const d = parseIsoDate(selected);
  const dateZh = formatShortDateZh(selected);
  const word = dayWord(selected, today, locale);
  const rest =
    Math.abs(diff) <= 1
      ? tr(locale, `${dateZh} ${WEEK_ZH[d.getUTCDay()]}`, d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }))
      : tr(locale, WEEK_ZH[d.getUTCDay()], d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' }));

  return (
    <div className="flex min-w-0 items-center gap-1">
      <button
        type="button"
        onClick={() => shift(-1)}
        aria-label={tr(locale, '前一天', 'Previous day')}
        className="-ml-2 cursor-pointer rounded-full p-1.5 text-ink-2 hover:bg-ink/8 hover:text-ink md:-ml-9"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <div className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
        {onHome ? (
          <button key={word} type="button" onClick={() => cueHome('replay')} aria-label={tr(locale, `${word}，再放一遍`, `${word}, play it again`)} className="heading-in press cursor-pointer font-display text-[26px] leading-none text-ink">{word}</button>
        ) : (
          <span key={word} className="heading-in font-display text-[26px] leading-none text-ink">{word}</span>
        )}
        <span className="truncate text-sm tabular-nums text-ink-2">{rest}</span>
      </div>
      <button
        type="button"
        onClick={() => shift(1)}
        aria-label={tr(locale, '后一天', 'Next day')}
        className="cursor-pointer rounded-full p-1.5 text-ink-2 hover:bg-ink/8 hover:text-ink"
      >
        <ChevronRight className="h-5 w-5" />
      </button>
      {diff !== 0 && (
        <Button size="sm" variant="subtle" onClick={() => setSelectedDate(today)}>
          {tr(locale, '回今天', 'Today')}
        </Button>
      )}
    </div>
  );
}

/** The name of a page that is not about one day. If a day other than today is picked, it says so */
function PageHeading({ tab, today }: { tab: AppTab; today: string }) {
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const selected = useHealthStore((s) => s.selectedDate);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const other = tab !== 'plan' && selected !== today;
  return (
    <div className="flex min-w-0 items-center gap-3 whitespace-nowrap">
      <h1 key={tab} className="heading-in font-display text-[26px] leading-none text-ink">{getNavLabel(tab, locale)}</h1>
      {other && (
        <>
          <span className="truncate text-sm tabular-nums text-ink-2">
            {tr(locale, `看的是 ${formatShortDateZh(selected)}`, `on ${parseIsoDate(selected).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })}`)}
          </span>
          <Button size="sm" variant="subtle" onClick={() => setSelectedDate(today)}>{tr(locale, '回今天', 'Today')}</Button>
        </>
      )}
    </div>
  );
}

/** Keeps a mark under whichever page is open, and slides it there when that changes */
function useFollow(box: React.RefObject<HTMLElement | null>, mark: React.RefObject<HTMLElement | null>, on: string) {
  const placed = useRef(false);
  useLayoutEffect(() => {
    const place = () => {
      const to = box.current?.querySelector<HTMLElement>('[aria-current="page"]');
      const m = mark.current;
      if (!m) return;
      m.style.opacity = to ? '1' : '0';
      if (!to || to.offsetWidth === 0) return;
      m.style.transition = placed.current ? '' : 'none';
      m.style.width = `${to.offsetWidth}px`;
      m.style.height = `${to.offsetHeight}px`;
      m.style.transform = `translate(${to.offsetLeft}px, ${to.offsetTop}px)`;
      placed.current = true;
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [box, mark, on]);
}

function useSyncLabel() {
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const enabled = useHealthStore((s) => s.cloudSyncEnabled);
  const status = useHealthStore((s) => s.cloudSyncStatus);
  const syncNow = useHealthStore((s) => s.triggerCloudSyncNow);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const label = !enabled
    ? tr(locale, '多设备同步', 'Sync devices')
    : status === 'syncing'
      ? tr(locale, '正在同步', 'Syncing')
      : status === 'error'
        ? tr(locale, '同步失败，点击重试', 'Sync failed, retry')
        : status === 'offline'
          ? tr(locale, '离线，联网后同步', 'Offline, will sync later')
          : tr(locale, '已同步', 'Synced');
  return { label, enabled, status, run: () => (enabled ? syncNow() : setActiveTab('plan')) };
}

export function AppShell({ children, today }: { children: React.ReactNode; today: string }) {
  const activeTab = useHealthStore((s) => s.activeTab);
  const save = useSaveFile();
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const theme = useHealthStore((s) => s.preferences.theme);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setWeightUnit = useHealthStore((s) => s.setWeightUnit);
  const setLocale = useHealthStore((s) => s.setLocale);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const noticeHidden = useHealthStore((s) => s.demoNoticeHidden);
  const dismissDemoBanner = useHealthStore((s) => s.dismissDemoBanner);
  const storageProblem = useHealthStore((s) => s.storageProblem);
  const exportJsonBackup = useHealthStore((s) => s.exportJsonBackup);
  const settingUp = useHealthStore((s) => s.onboardingOpen);
  const onOtherDay = useHealthStore((s) => s.selectedDate !== today);
  const setOnboardingOpen = useHealthStore((s) => s.setOnboardingOpen);
  const setCommandPaletteOpen = useHealthStore((s) => s.setCommandPaletteOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const setNewsOpen = useHealthStore((s) => s.setNewsOpen);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const closeQuickLog = useHealthStore((s) => s.closeQuickLog);
  const writing = useHealthStore((s) => s.quickLog.open);
  const rail = useRef<HTMLElement>(null);
  const railPill = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const barPill = useRef<HTMLSpanElement>(null);
  useFollow(rail, railPill, activeTab);
  useFollow(bar, barPill, activeTab);
  const profileName = useHealthStore((s) => s.profile.name);
  const hasEarlier = useHealthStore((s) => s.foodLogs.some((f) => f.date < today) || s.weightLogs.some((w) => w.date < today));
  const sampleFrom = useHealthStore((s) => (s.preferences.showDemoBanner ? sampleDay(s) : today));
  const isEn = isEnglishLocale(locale);
  const sync = useSyncLabel();
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const [meOpen, setMeOpen] = useState(false);

  useEffect(() => {
    document.documentElement.lang = isEn ? 'en' : 'zh-CN';
  }, [isEn]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void checkForAppUpdate(APP_VERSION).then((res) => {
        if (active && res.ok && res.hasUpdate) setNewVersion(res.latestVersion);
      });
    }, 4000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const streak = useStreak(today).currentStreak;

  const go = (tab: AppTab) => {
    setActiveTab(tab);
    setMeOpen(false);
    window.scrollTo({ top: 0 });
  };
  const SyncIcon = sync.status === 'syncing' ? RefreshCw : Cloud;

  return (
    <div className="shell flex min-h-screen flex-col md:flex-row" data-setup={settingUp || undefined}>
      {/* Desktop rail */}
      <aside inert={settingUp} className="shell-side hidden w-[212px] shrink-0 flex-col px-4 pb-5 pt-6 md:sticky md:top-0 md:flex md:h-screen">
        <button type="button" onClick={() => go('dashboard')} className="cursor-pointer px-3 text-left" aria-label="轻律 LeanPulse">
          <span className="font-display block text-[40px] leading-none text-ink">轻律</span>
          <span className="mt-1.5 block text-xs text-ink-3">LeanPulse</span>
        </button>

        <nav ref={rail} className="relative mt-9 space-y-0.5" aria-label={tr(locale, '主导航', 'Main')}>
          <span ref={railPill} className="nav-pill rounded-full bg-panel" aria-hidden="true" />
          {NAV.map(({ id, icon: Icon }) => {
            const on = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'press relative flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2.5 text-[15px]',
                  on ? 'font-semibold text-ink' : 'text-ink-2 hover:bg-ink/6 hover:text-ink',
                )}
              >
                <Icon className={cn('h-[19px] w-[19px]', on && 'text-yolk-t')} strokeWidth={on ? 2.2 : 1.8} />
                {getNavLabel(id, locale)}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 px-3 text-sm text-ink-2">
          {streak > 0 ? tr(locale, `连续 ${streak} 天了`, `${streak} days in a row`) : noStreakLabel(hasEarlier, locale)}
        </div>

        <div className="mt-auto space-y-1">
          <button
            type="button"
            onClick={sync.run}
            className={cn(
              'flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2 text-sm text-ink-2 hover:bg-ink/6 hover:text-ink',
              sync.status === 'error' && 'text-brine-t',
            )}
          >
            <SyncIcon className={cn('h-4 w-4', sync.status === 'syncing' && 'animate-spin')} />
            <span className="truncate">{sync.label}</span>
          </button>
          <button
            type="button"
            onClick={() => setIphoneGuideOpen(true)}
            className="flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2 text-sm text-ink-2 hover:bg-ink/6 hover:text-ink"
          >
            <Download className="h-4 w-4" />
            {newVersion ? (
              <span className="font-medium text-yolk-t">{tr(locale, `更新到 ${newVersion}`, `Update to ${newVersion}`)}</span>
            ) : (
              tr(locale, '手机和电脑版', 'Apps')
            )}
          </button>
          <div className="flex items-center justify-between px-1 pt-2">
            <button
              type="button"
              onClick={(e) => reveal(e.currentTarget, toggleTheme)}
              aria-label={theme === 'dark' ? tr(locale, '换成浅色', 'Light theme') : tr(locale, '换成深色', 'Dark theme')}
              className="cursor-pointer rounded-full p-2 text-ink-2 hover:bg-ink/8 hover:text-ink"
            >
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </button>
            <button
              type="button"
              onClick={() => setLocale(isEn ? 'zh' : 'en')}
              className="cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-ink/8 hover:text-ink"
            >
              {isEn ? '中文' : 'English'}
            </button>
            <button
              type="button"
              onClick={() => setNewsOpen(true)}
              title={tr(locale, '有什么新的', 'What is new')}
              className="cursor-pointer rounded-full px-2 py-1.5 text-xs tabular-nums text-ink-3 hover:bg-ink/8 hover:text-ink"
            >
              {APP_VERSION}
            </button>
          </div>
        </div>
      </aside>

      <div className="page-frame flex min-w-0 flex-1 flex-col pb-24 md:pb-10" data-page={activeTab}>
        <header inert={settingUp} className="shell-head safe-top sticky top-0 z-30 bg-canvas pb-3 md:pt-6">
          <div className="mx-auto flex w-full max-w-(--page) items-center justify-between gap-3 px-4 md:px-8">
            {activeTab === 'dashboard' || activeTab === 'diary' ? <DayHeading today={today} /> : <PageHeading tab={activeTab} today={today} />}
            <div className="flex shrink-0 items-center gap-1.5">
              {activeTab !== 'dashboard' && <button
                type="button"
                onClick={() => openQuickLog()}
                className="hidden h-11 w-[min(34vw,360px)] cursor-text items-center gap-3 rounded-full bg-panel pl-5 pr-2 text-left text-sm text-ink-3 transition hover:text-ink-2 lg:flex"
              >
                <span className="flex-1 truncate">{tr(locale, '吃了什么？两个鸡蛋一杯豆浆', 'What did you have? 2 eggs and toast')}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-yolk text-on-yolk">
                  <Plus className="h-[18px] w-[18px]" strokeWidth={2.4} />
                </span>
              </button>}
              <Button className="hidden md:inline-flex lg:hidden" onClick={() => openQuickLog()}>
                <Plus className="h-4 w-4" /> {tr(locale, '记一笔', 'Log')}
              </Button>
              {/* The first page and the assistant have one of their own, next to where one writes */}
              {activeTab !== 'dashboard' && activeTab !== 'ai' && (
                <button
                  type="button"
                  onClick={askForPhotos}
                  aria-label={tr(locale, '拍照识别', 'Photo log')}
                  title={tr(locale, '拍照识别', 'Photo log')}
                  className={cn('cursor-pointer rounded-full p-2.5 text-ink-2 hover:bg-ink/8 hover:text-ink', activeTab === 'diary' && onOtherDay && 'max-sm:hidden')}
                >
                  <Camera className="h-5 w-5" strokeWidth={1.8} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label={tr(locale, '搜索和快捷指令', 'Search and commands')}
                title="Ctrl K"
                className="hidden cursor-pointer rounded-full p-2.5 text-ink-2 hover:bg-ink/8 hover:text-ink md:block"
              >
                <Search className="h-5 w-5" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={() => setMeOpen(true)}
                aria-label={tr(locale, '我的', 'Me')}
                className="relative cursor-pointer rounded-full p-2.5 text-ink-2 hover:bg-ink/8 hover:text-ink md:hidden"
              >
                <UserRound className="h-5 w-5" strokeWidth={1.8} />
                {newVersion && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brine" />}
              </button>
            </div>
          </div>
        </header>

        {/* What the app has to say comes one under the other, most pressing first */}
        {!settingUp && <div className="mx-auto w-full max-w-(--page) space-y-2 px-4 md:px-8">
          {storageProblem && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] bg-chili/14 px-5 py-3 text-sm text-ink">
              <p className="min-w-0 flex-1 basis-64">
                {storageBlocked()
                  ? tr(
                      locale,
                      '这个浏览器不让网页存东西，你记的一关掉就没了。换个浏览器打开，或者在浏览器设置里允许本站存数据。',
                      'This browser does not let pages store anything, so what you log is gone once you close it. Open this in another browser, or allow this site to store data.',
                    )
                  : tr(
                      locale,
                      '这台设备存不下了，刚记的还没有存住，关掉就会丢。先导出备份，再清出一点空间。',
                      'This device is out of space. What you just logged is not saved and will be lost on closing. Export a backup, then free some space.',
                    )}
              </p>
              <Button size="sm" onClick={() => void save(exportJsonBackup(), `leanpulse-backup-${today}.json`, 'application/json', tr(locale, '备份已保存', 'Backup saved'))}>
                {tr(locale, '导出备份', 'Export backup')}
              </Button>
            </div>
          )}

          <WhatsNewNotice />

          {isDemo && !noticeHidden && (
            <div className="flex items-center justify-between gap-x-4 rounded-full bg-panel py-1 pl-4 pr-1 text-sm text-ink-2 md:pl-5">
              <p className="min-w-0 flex-1 truncate">
                <span className="max-sm:sr-only">{tr(locale, '这是一份 ', 'This is a ')}</span>
                {tr(locale, '12 周的示范记录', '12-week sample')}
                <span className="max-sm:sr-only">
                  {sampleFrom < today
                    ? tr(locale, `，停在 ${formatShortDateZh(sampleFrom)}。`, ` that ends on ${parseIsoDate(sampleFrom).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })}. `)
                    : tr(locale, '，停在傍晚。', ', paused in the late afternoon. ')}
                </span>
                <span className="max-lg:sr-only">{tr(locale, '随便点，不会影响真实数据。', 'Try anything, nothing real is touched.')}</span>
              </p>
              <div className="flex shrink-0 items-center">
                <button type="button" onClick={() => setOnboardingOpen(true)} className="press h-9 cursor-pointer rounded-full bg-yolk px-4 text-xs font-semibold text-on-yolk">
                  {tr(locale, '开始我的', 'Start mine')}
                </button>
                <button type="button" onClick={() => go('plan')} className="press h-9 cursor-pointer rounded-full px-3 text-xs font-medium hover:bg-ink/8 hover:text-ink max-sm:px-2.5">
                  {tr(locale, '找回', 'Restore')}
                </button>
                <button type="button" onClick={dismissDemoBanner} aria-label={tr(locale, '知道了', 'Got it')} className="press cursor-pointer rounded-full p-2 hover:bg-ink/8 hover:text-ink">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </div>}

        <main className="mx-auto w-full max-w-(--page) flex-1 px-4 py-5 md:px-8 md:py-7">{children}</main>
      </div>

      {/* Phone bar: the log button sits under the thumb */}
      <nav
        aria-label={tr(locale, '主导航', 'Main')}
        inert={settingUp}
        className="shell-bar safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas px-3 pt-1.5 md:hidden"
      >
        <div ref={bar} className="relative mx-auto grid max-w-md grid-cols-5 items-center">
          <span ref={barPill} className="nav-pill nav-dot" aria-hidden="true" />
          {[NAV[0], NAV[1], null, NAV[3], NAV[4]].map((item) =>
            item ? (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={activeTab === item.id ? 'page' : undefined}
                className={cn(
                  'press relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px]',
                  activeTab === item.id ? 'font-semibold text-ink' : 'text-ink-3',
                )}
              >
                <item.icon className={cn('h-[22px] w-[22px]', activeTab === item.id && 'text-yolk-t')} strokeWidth={activeTab === item.id ? 2.2 : 1.8} />
                {getNavLabel(item.id, locale, true)}
              </button>
            ) : (
              <button
                key="log"
                type="button"
                onClick={() => (writing ? closeQuickLog() : openQuickLog())}
                aria-label={writing ? tr(locale, '不记了', 'Cancel') : tr(locale, '记一笔', 'Log')}
                className={cn('nav-plus', writing && 'is-open')}
              >
                <Plus className="h-7 w-7" strokeWidth={2.4} />
              </button>
            ),
          )}
        </div>
      </nav>

      <Modal open={meOpen} onClose={() => setMeOpen(false)} title={profileName || tr(locale, '我的', 'Me')} subtitle={streak > 0 ? tr(locale, `连续 ${streak} 天`, `${streak} days in a row`) : noStreakLabel(hasEarlier, locale)}>
        <div className="space-y-1">
          {[
            { icon: SlidersHorizontal, label: getNavLabel('plan', locale), run: () => go('plan') },
            { icon: Sparkle, label: getNavLabel('ai', locale), run: () => go('ai') },
            { icon: SyncIcon, label: sync.label, run: () => { sync.run(); setMeOpen(false); } },
            { icon: Search, label: tr(locale, '搜索和快捷指令', 'Search and commands'), run: () => { setMeOpen(false); setCommandPaletteOpen(true); } },
            {
              icon: Download,
              label: newVersion ? tr(locale, `更新到 ${newVersion}`, `Update to ${newVersion}`) : tr(locale, '安装手机版，检查更新', 'Install and updates'),
              run: () => { setMeOpen(false); setIphoneGuideOpen(true); },
            },
          ].map(({ icon: Icon, label, run }) => (
            <button key={label} type="button" onClick={run} className="flex w-full cursor-pointer items-center gap-4 rounded-2xl px-3 py-3.5 text-left text-base text-ink hover:bg-ink/6">
              <Icon className="h-5 w-5 text-ink-2" strokeWidth={1.8} />
              {label}
            </button>
          ))}
        </div>
        <div className="mt-4 space-y-3 border-t border-line-2 pt-4">
          {[
            {
              label: tr(locale, '外观', 'Theme'),
              node: (
                <Segmented
                  label={tr(locale, '外观', 'Theme')}
                  value={theme}
                  onChange={(t) => t !== theme && reveal(document.activeElement, toggleTheme)}
                  options={[{ id: 'light', label: tr(locale, '葱白', 'Light') }, { id: 'dark', label: tr(locale, '茄紫', 'Dark') }]}
                />
              ),
            },
            {
              label: tr(locale, '体重单位', 'Weight unit'),
              node: (
                <Segmented
                  label={tr(locale, '体重单位', 'Weight unit')}
                  value={weightUnit}
                  onChange={setWeightUnit}
                  options={[{ id: 'kg', label: 'kg' }, { id: 'jin', label: tr(locale, '斤', 'jin') }, { id: 'lbs', label: 'lbs' }]}
                />
              ),
            },
            {
              label: tr(locale, '语言', 'Language'),
              node: (
                <Segmented
                  label={tr(locale, '语言', 'Language')}
                  value={isEn ? 'en' : 'zh'}
                  onChange={setLocale}
                  options={[{ id: 'zh', label: '中文' }, { id: 'en', label: 'English' }]}
                />
              ),
            },
          ].map((r) => (
            <div key={r.label} className="flex items-center justify-between px-3 text-sm text-ink-2">
              {r.label}
              {r.node}
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
