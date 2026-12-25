import { useState } from 'react';

const KEY = 'leanpulse-knows';

function known(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether someone has found out about a thing on this device. A hint about it is only for those who have not */
export function useKnown(what: string): [boolean, () => void] {
  const [yes, setYes] = useState(() => known().includes(what));
  return [
    yes,
    () => {
      if (yes) return;
      setYes(true);
      try {
        localStorage.setItem(KEY, JSON.stringify([...known(), what]));
      } catch {
        // They will be told once more, that is all
      }
    },
  ];
}
