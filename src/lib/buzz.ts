import { calm } from '@/lib/motion';

/** A tick in the hand, on phones that can. Things that keep still for someone also keep quiet */
export function buzz(pattern: number | number[]) {
  if (calm()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Not allowed here
  }
}
