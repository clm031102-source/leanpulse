import { useEffect, useRef, useState } from 'react';
import { getNow } from '@/lib/clock';
import { BEIJING_OFFSET_MS, toLocalIsoDate } from '@/lib/date';
import { useHealthStore } from '@/store/useHealthStore';

/** Align ticks to Beijing wall time, including after sleep or back/forward navigation. */
function useClock(periodMs: number): Date {
  const [real, setReal] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setReal(now);
      const elapsed = (now.getTime() + BEIJING_OFFSET_MS) % periodMs;
      timer = window.setTimeout(tick, periodMs - elapsed);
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
