import { useEffect, useRef, useState } from 'react';
import { getNow } from '@/lib/clock';
import { toLocalIsoDate, wallTime } from '@/lib/date';
import { useHealthStore } from '@/store/useHealthStore';

/** Align ticks to the app's clock, including after sleep or back/forward navigation. */
function useClock(periodMs: number): Date {
  const [real, setReal] = useState(() => new Date());
  // Switching clocks changes the date without the time moving
  useHealthStore((s) => s.profile.clock);
  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setReal(now);
      const elapsed = wallTime(now.getTime()) % periodMs;
      // Never sleep past an hour: a day on which clocks change is not 24 hours long
      timer = window.setTimeout(tick, Math.min(periodMs - elapsed, 3_600_000));
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    window.addEventListener('pageshow', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
      window.removeEventListener('pageshow', tick);
    };
  }, [periodMs]);
  return real;
}

export function useNow(): Date {
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  return getNow(isDemo, useClock(30_000));
}

/** Manual entry must use the real clock even while the demo dial shows a later hour. */
export function useWallClock(): Date {
  return useClock(60_000);
}

/**
 * An installed app can stay open for days. Without this, "today" stayed on the day it was
 * opened and new meals were filed under yesterday.
 */
export function useFollowMidnight(): string {
  const today = toLocalIsoDate(useClock(86_400_000));
  const seen = useRef(today);
  const rollToToday = useHealthStore((s) => s.rollToToday);
  useEffect(() => {
    if (today === seen.current) return;
    rollToToday(seen.current, today);
    seen.current = today;
  }, [today, rollToToday]);
  return today;
}
