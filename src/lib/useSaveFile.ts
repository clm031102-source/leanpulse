import { useCallback } from 'react';
import { tr } from '@/lib/i18n';
import { saveFile } from '@/lib/saveFile';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';

/**
 * Saves a file and says what really became of it. `note` follows either way.
 * Answers whether the person now has the file.
 */
export function useSaveFile() {
  const locale = useLocale();
  const showToast = useHealthStore((s) => s.showToast);
  return useCallback(
    async (content: string | Blob, name: string, mime: string, done: string, note?: string): Promise<boolean> => {
      const outcome = await saveFile(content, name, mime);
      if (outcome === 'cancelled') return false;
      if (outcome === 'failed') {
        showToast(tr(locale, '没存成。可以先开多设备同步', 'Not saved. Syncing to another device works meanwhile'));
        return false;
      }
      // The share sheet hands the file over; whether that app kept it is not ours to say
      const result = outcome === 'shared' ? tr(locale, '已经交给你选的应用', 'Handed to the app you picked') : done;
      showToast(note ? tr(locale, `${result}。${note}`, `${result}. ${note}`) : result);
      return true;
    },
    [locale, showToast],
  );
}
