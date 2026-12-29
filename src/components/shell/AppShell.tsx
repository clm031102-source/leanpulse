import { useEffect, useMemo, useRef, useState, type ElementType, type ReactNode } from 'react';
import { Camera, Cloud, CloudOff, Download, LineChart, Plus, RefreshCw, Sparkle, Sprout, SunMedium, UserRound } from 'lucide-react';
import type { AppTab } from '@/types/health';
import { APP_VERSION, checkForAppUpdate } from '@/lib/appUpdater';
import { cn } from '@/lib/cn';
import { getNavLabel, tr } from '@/lib/i18n';
import { useActiveRect } from '@/lib/motion';
import { computeLogStreak } from '@/lib/nutrition';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, IconButton } from '@/components/ui';
import { DayHeading } from './DayHeading';
import { Notices } from './Notices';

const NAV: { id: AppTab; icon: ElementType }[] = [
  { id: 'today', icon: SunMedium },
  { id: 'trends', icon: LineChart },
  { id: 'streak', icon: Sprout },
  { id: 'ai', icon: Sparkle },
  { id: 'me', icon: UserRound },
];
/** The phone bar keeps four places and gives the middle to the log button */
const PHONE_NAV: (AppTab | null)[] = ['today', 'trends', null, 'streak', 'me'];
/** Pages that are about a particular day show which day in the header */
const DAY_PAGES = new Set<AppTab>(['today', 'trends', 'ai']);

function useSyncStatus() {
  const locale = useLocale();
  const enabled = useHealthStore((s) => s.cloudSyncEnabled);
  const status = useHealthStore((s) => s.cloudSyncStatus);
  const syncNow = useHealthStore((s) => s.triggerCloudSyncNow);
  const openMe = useHealthStore((s) => s.openMe);
  const label = !enabled
    ? tr(locale, '多设备同步', 'Sync devices')
    : status === 'syncing'
      ? tr(locale, '正在同步', 'Syncing')
      : status === 'error'
        ? tr(locale, '同步失败，点击重试', 'Sync failed, retry')
        : status === 'offline'
          ? tr(locale, '离线，联网后同步', 'Offline, will sync later')
          : tr(locale, '已同步', 'Synced');
  const icon = status === 'syncing' ? RefreshCw : status === 'offline' ? CloudOff : Cloud;
  return { label, icon, status, run: () => (enabled ? syncNow() : openMe('sync')) };
}

/** Asks GitHub once, a few seconds after opening, whether a newer version is out */
function useNewVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void checkForAppUpdate(APP_VERSION).then((res) => {
        if (active && res.ok && res.hasUpdate) setVersion(res.latestVersion);
      });
    }, 4000);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  return version;
}

export function AppShell({ children, today }: { children: ReactNode; today: string }) {
  const locale = useLocale();
  const activeTab = useHealthStore((s) => s.activeTab);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const openLog = useHealthStore((s) => s.openLog);
  const openSheet = useHealthStore((s) => s.openSheet);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const restDates = useHealthStore((s) => s.streakFreezeDates);
  const sync = useSyncStatus();
  const newVersion = useNewVersion();
  const rail = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const railMark = useActiveRect(rail, '[aria-current="page"]', activeTab);
  const barMark = useActiveRect(bar, '[aria-current="page"]', activeTab);

  useEffect(() => {
    document.documentElement.lang = locale === 'en' ? 'en' : 'zh-CN';
  }, [locale]);

  const streak = useMemo(() => computeLogStreak(foodLogs, restDates, today).current, [foodLogs, restDates, today]);
  const go = (tab: AppTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  };
  const SyncIcon = sync.icon;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="hidden w-[208px] shrink-0 flex-col px-4 pb-5 pt-6 md:sticky md:top-0 md:flex md:h-screen">
        <button type="button" onClick={() => go('today')} className="cursor-pointer px-3 text-left" aria-label="LeanPulse 轻律">
          <span className="font-display block text-[40px] leading-none text-ink">轻律</span>
          <span className="mt-1.5 block text-xs text-ink-3">LeanPulse</span>
        </button>

        <nav ref={rail} className="relative mt-9 space-y-0.5" aria-label={tr(locale, '主导航', 'Main')}>
          {railMark && (
            <span
              aria-hidden="true"
              data-instant={!railMark.slide}
              className="lp-thumb absolute left-0 top-0 w-full rounded-full bg-panel"
              style={{ height: railMark.h, transform: `translateY(${railMark.y}px)` }}
            />
          )}
          {NAV.map(({ id, icon: Icon }) => {
            const on = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'relative flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2.5 text-[15px] transition-colors duration-200',
                  on ? 'font-semibold text-ink' : 'text-ink-2 hover:text-ink',
                )}
              >
                <Icon className={cn('h-[19px] w-[19px] transition-colors duration-200', on && 'text-yolk-t')} strokeWidth={on ? 2.2 : 1.8} />
                {getNavLabel(id, locale)}
                {id === 'me' && newVersion && <span className="ml-auto h-2 w-2 rounded-full bg-brine" />}
              </button>
            );
          })}
        </nav>

        <p className="mt-6 px-3 text-sm text-ink-2">
          {streak > 0 ? tr(locale, `连续记了 ${streak} 天`, `${streak} days in a row`) : tr(locale, '今天是第一天', 'Day one')}
        </p>

        <div className="mt-auto space-y-0.5">
          <button
            type="button"
            onClick={sync.run}
            className={cn(
              'flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2 text-sm text-ink-2 transition-colors hover:bg-ink/6 hover:text-ink',
              sync.status === 'error' && 'text-brine-t',
            )}
          >
            <SyncIcon className={cn('h-4 w-4', sync.status === 'syncing' && 'animate-spin')} />
            <span className="truncate">{sync.label}</span>
          </button>
          <button
            type="button"
            onClick={() => openSheet({ kind: 'apps' })}
            className="flex w-full cursor-pointer items-center gap-3 rounded-full px-3 py-2 text-sm text-ink-2 transition-colors hover:bg-ink/6 hover:text-ink"
          >
            <Download className="h-4 w-4" />
            {newVersion ? (
              <span className="font-medium text-yolk-t">{tr(locale, `更新到 ${newVersion}`, `Update to ${newVersion}`)}</span>
            ) : (
              <span className="flex w-full items-baseline justify-between">
                {tr(locale, '手机和电脑版', 'Apps')}
                <span className="text-xs tabular-nums text-ink-3">{APP_VERSION}</span>
              </span>
            )}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col pb-24 md:pb-10">
        <header className="safe-top sticky top-0 z-30 bg-canvas pb-3 md:pt-6">
          <div className="mx-auto flex min-h-11 max-w-[1120px] items-center justify-between gap-3 px-4 md:px-8">
            {DAY_PAGES.has(activeTab) ? (
              <DayHeading today={today} />
            ) : (
              <h1 key={activeTab} className="fade-in font-display text-[26px] leading-none text-ink">{getNavLabel(activeTab, locale)}</h1>
            )}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => openLog()}
                className="lp-press hidden h-11 w-[min(34vw,360px)] cursor-text items-center gap-3 rounded-full bg-panel pl-5 pr-2 text-left text-sm text-ink-3 hover:text-ink-2 lg:flex"
              >
                <span className="flex-1 truncate">{tr(locale, '吃了什么？两个鸡蛋一杯豆浆', 'What did you have? 2 eggs and toast')}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-yolk text-on-yolk">
                  <Plus className="h-[18px] w-[18px]" strokeWidth={2.4} />
                </span>
              </button>
              <Button className="hidden md:inline-flex lg:hidden" onClick={() => openLog()}>
                <Plus className="h-4 w-4" /> {tr(locale, '记一笔', 'Log')}
              </Button>
              <IconButton
                label={tr(locale, '拍照识别', 'Log from a photo')}
                onClick={() => go('ai')}
                aria-current={activeTab === 'ai' ? 'page' : undefined}
                className={cn('p-2.5 md:hidden', activeTab === 'ai' && 'bg-panel text-yolk-t')}
              >
                <Camera className="h-5 w-5" strokeWidth={activeTab === 'ai' ? 2.2 : 1.8} />
              </IconButton>
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1120px] px-4 empty:hidden md:px-8">
          <Notices />
        </div>

        <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-5 md:px-8 md:py-7">{children}</main>
      </div>

      {/* Phone bar: the log button sits under the thumb */}
      <nav aria-label={tr(locale, '主导航', 'Main')} className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas px-3 pt-1.5 md:hidden">
        <div ref={bar} className="relative mx-auto grid max-w-md grid-cols-5 items-center">
          {barMark && (
            <span
              aria-hidden="true"
              data-instant={!barMark.slide}
              className="lp-thumb absolute -top-1.5 left-0 flex justify-center"
              style={{ width: barMark.w, transform: `translateX(${barMark.x}px)` }}
            >
              <span className="h-[3px] w-7 rounded-full bg-yolk" />
            </span>
          )}
          {PHONE_NAV.map((id) => {
            if (!id) {
              return (
                <button
                  key="log"
                  type="button"
                  onClick={() => openLog()}
                  aria-label={tr(locale, '记一笔', 'Log')}
                  className="lp-press mx-auto flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-yolk text-on-yolk"
                >
                  <Plus className="h-7 w-7" strokeWidth={2.4} />
                </button>
              );
            }
            const Icon = NAV.find((n) => n.id === id)!.icon;
            const on = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                aria-current={on ? 'page' : undefined}
                className={cn('lp-press relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl py-1.5 text-[11px] transition-colors', on ? 'font-semibold text-ink' : 'text-ink-3')}
              >
                <Icon className={cn('h-[22px] w-[22px] transition-colors', on && 'text-yolk-t')} strokeWidth={on ? 2.2 : 1.8} />
                {getNavLabel(id, locale, true)}
                {id === 'me' && newVersion && <span className="absolute right-[26%] top-1 h-2 w-2 rounded-full bg-brine" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
