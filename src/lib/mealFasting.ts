import type { FastingSession, FoodLogEntry } from '@/types/health';
import { dateAtMinutes } from './clock.ts';
import { toLocalIsoDate } from './date.ts';
import { FAST_BREAKING_KCAL, foodMinutes } from './dayClock.ts';

const MIN_FAST_MS = 30 * 60_000;

export function nextFastUpdate(session: FastingSession, now: number): number {
  return Math.max(now, (session.updatedAt ?? session.endAt ?? 0) + 1);
}

/** Keep the 3.0 rule for the dial, chat and external reports. */
function firstMeal(
  startAt: number, foods: FoodLogEntry[], now: number, before = Infinity,
) {
  let first: { id: string; at: number } | undefined;
  for (const f of foods) {
    if (!(f.calories >= FAST_BREAKING_KCAL)) continue;
    const at = dateAtMinutes(f.date, foodMinutes(f).minutes);
    if (at > startAt + MIN_FAST_MS && at <= now + 60_000 && at < before && (!first || at < first.at)) {
      first = { id: f.id, at };
    }
  }
  return first;
}

export function closeFastOnMeal(
  sessions: FastingSession[], foods: FoodLogEntry[], now = Date.now(),
): { sessions: FastingSession[]; closedHours: number | null } {
  const active = sessions.find((s) => s.endAt === null);
  if (!active) return { sessions, closedHours: null };
  const today = toLocalIsoDate(new Date(now));
  const meal = firstMeal(active.startAt, foods.filter((f) => f.date === today), now);
  if (!meal) return { sessions, closedHours: null };
  return {
    sessions: sessions.map((s) => s === active
      ? { ...s, endAt: meal.at, endedByFoodId: meal.id, updatedAt: nextFastUpdate(s, now) }
      : s),
    closedHours: (meal.at - active.startAt) / 3_600_000,
  };
}

/** Undo only the affected fast. A later meal or a newer timer must survive the undo. */
export function reconcileRemovedMeals(
  sessions: FastingSession[], remaining: FoodLogEntry[], removed: Set<string>, now = Date.now(),
): FastingSession[] {
  if (!sessions.some((s) => s.endedByFoodId && removed.has(s.endedByFoodId))) return sessions;
  return sessions.map((s) => {
    if (!s.endedByFoodId || !removed.has(s.endedByFoodId)) return s;
    const nextStart = sessions.reduce((next, other) =>
      other.startAt > s.startAt ? Math.min(next, other.startAt) : next, Infinity);
    // As at entry time, untimed historical backfills cannot stop a running timer.
    const logged = remaining.filter((f) => f.timestamp >= s.startAt && f.timestamp < nextStart &&
      f.date === toLocalIsoDate(new Date(f.timestamp)));
    const next = firstMeal(s.startAt, logged, now, nextStart);
    return {
      ...s,
      endAt: next?.at ?? (Number.isFinite(nextStart) ? s.endAt : null),
      endedByFoodId: next?.id,
      updatedAt: nextFastUpdate(s, now),
    };
  });
}

export function checkFastWindow(sessions: FastingSession[], hours: number, end: number, now: number) {
  if (!Number.isFinite(hours) || hours < 4 || hours > 48) return 'duration';
  if (!Number.isFinite(end) || end > now) return 'time';
  const start = end - hours * 3_600_000;
  if (sessions.some((s) => s.startAt < end && (s.endAt === null || s.endAt > start))) return 'overlap';
  return null;
}
