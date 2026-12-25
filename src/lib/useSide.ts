import { useState } from 'react';

/** Which side a new date comes in from: 1 from the right for a later one, -1 for an earlier one, 0 at first */
export function useSide(value: string): number {
  const [was, setWas] = useState(value);
  const [side, setSide] = useState(0);
  if (was !== value) {
    setWas(value);
    setSide(value > was ? 1 : -1);
  }
  return side;
}
