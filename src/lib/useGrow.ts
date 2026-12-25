import { useLayoutEffect, useRef } from 'react';

/** A text box as tall as what is in it */
export function useGrow(text: string, most = 160) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = 'auto';
    if (el.scrollHeight > 0) el.style.height = `${Math.min(most, el.scrollHeight)}px`;
  }, [text, most]);
  return box;
}
