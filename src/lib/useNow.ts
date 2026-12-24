import { useEffect, useState } from 'react';
import { getNow } from '@/lib/clock';
import { toLocalIsoDate } from '@/lib/date';
import { useHealthStore } from '@/store/useHealthStore';

/** The current moment, refreshed every half minute and whenever the app is reopened */
export function useNow(): Date {
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const [real, setReal] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setReal(new Date());
    const id = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return getNow(isDemo, real);
}

/**
 * An installed app can stay open for days. Without this, "today" stayed on the day it was
 * opened and new meals were filed under yesterday.
 */
export function useFollowMidnight(): string {
  const now = useNow();
  const today = toLocalIsoDate(now);
  const [seen, setSeen] = useState(today);
  const rollToToday = useHealthStore((s) => s.rollToToday);
  useEffect(() => {
    if (today === seen) return;
    rollToToday(seen, today);
    setSeen(today);
  }, [today, seen, rollToToday]);
  return today;
}
