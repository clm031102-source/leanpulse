import { toLocalIsoDate } from '@/lib/date';

/** The sample profile is always shown at late afternoon, so its day never looks empty. */
export const DEMO_CLOCK_MINUTES = 17 * 60 + 20;

export function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function getNow(isDemo: boolean, real: Date = new Date()): Date {
  if (!isDemo || minutesOfDay(real) >= DEMO_CLOCK_MINUTES) return real;
  const d = new Date(real);
  d.setHours(Math.floor(DEMO_CLOCK_MINUTES / 60), DEMO_CLOCK_MINUTES % 60, 0, 0);
  return d;
}

export function toHhMm(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function parseHhMm(value: string | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? '');
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? h * 60 + m : null;
}

/** Epoch ms of a local date at a given minute of the day */
export function dateAtMinutes(dateIso: string, minutes: number): number {
  const [y, mo, d] = dateIso.split('-').map(Number);
  return new Date(y, mo - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0).getTime();
}

export function isSameLocalDate(ms: number, dateIso: string): boolean {
  return toLocalIsoDate(new Date(ms)) === dateIso;
}
