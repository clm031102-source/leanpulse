import { useEffect, useState } from 'react';
import { takePhotos } from '@/store/usePhotos';

const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/** Images can be dropped anywhere on the page, or pasted without choosing a box first. Says whether some are being held over it */
export function usePhotoDrop(off: boolean): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (off) return;
    const enter = (e: DragEvent) => { if (carriesFiles(e)) setOver(true); };
    // Without this the browser would open the file in place of the app
    const hold = (e: DragEvent) => { if (carriesFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const drop = (e: DragEvent) => {
      if (!carriesFiles(e)) return;
      e.preventDefault();
      setOver(false);
      takePhotos(e.dataTransfer!.files);
    };
    const paste = (e: ClipboardEvent) => {
      if (!e.defaultPrevented && takePhotos(e.clipboardData?.files ?? [])) e.preventDefault();
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', hold);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', hold);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
      setOver(false);
    };
  }, [off]);
  return over;
}
