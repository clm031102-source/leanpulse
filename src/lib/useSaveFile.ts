import { useCallback } from 'react';
import { tr } from '@/lib/i18n';
import { saveFile } from '@/lib/saveFile';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';

/** Saves a file and says so only when it worked */
export function useSaveFile() {
  const locale = useLocale();
  const showToast = useHealthStore((s) => s.showToast);
  return useCallback(
    async (content: string | Blob, name: string, mime: string, done: string) => {
      const outcome = await saveFile(content, name, mime);
      if (outcome === 'cancelled') return;
      showToast(outcome === 'failed' ? tr(locale, '没存成。可以先开多设备同步', 'Not saved. Syncing to another device works meanwhile') : done);
    },
    [locale, showToast],
  );
}
