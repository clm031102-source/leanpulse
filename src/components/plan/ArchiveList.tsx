import { useEffect, useState } from 'react';
import { countRecords, listArchive, readCopy, type ArchiveEntry, type ArchiveReason } from '@/lib/archive';
import { formatBeijingTime, toLocalIsoDate } from '@/lib/date';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button } from '@/components/ui/Primitives';

const REASON: Record<ArchiveReason, { zh: string; en: string }> = {
  daily: { zh: '', en: '' },
  import: { zh: '恢复备份之前', en: 'Before a backup was restored' },
  clear: { zh: '清空之前', en: 'Before clearing' },
  restore: { zh: '回退之前', en: 'Before going back' },
  sync: { zh: '同步之前', en: 'Before a sync' },
};

/** Copies the app keeps by itself, each one a tap away */
export function ArchiveList() {
  const locale = useLocale();
  const restore = useHealthStore((s) => s.restoreCopy);
  const showToast = useHealthStore((s) => s.showToast);
  // Changes whenever the records do, which is also when a new copy may have been made
  const updatedAt = useHealthStore((s) => s.updatedAt);
  const [entries, setEntries] = useState<ArchiveEntry[]>([]);
  const [all, setAll] = useState(false);
  const today = toLocalIsoDate();

  useEffect(() => {
    let active = true;
    // Copies are written in the background, so give the one just made a moment to land
    const timer = setTimeout(() => void listArchive().then((list) => active && setEntries(list)), 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [updatedAt]);

  const now = countRecords(useHealthStore.getState());
  const label = (e: ArchiveEntry) => `${formatDisplayDateLocalized(e.day, today, locale)} ${formatBeijingTime(e.at)}`;

  const goBack = async (e: ArchiveEntry) => {
    const copy = await readCopy(e.key);
    if (!copy) {
      showToast(tr(locale, '这一份打不开了，试试前一份', 'This copy cannot be opened. Try an older one'));
      return;
    }
    restore(copy, tr(locale, `回到${label(e)} 了`, `Back to ${label(e)}`));
  };

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h3 className="text-sm font-medium text-ink">{tr(locale, '自动存档', 'Automatic copies')}</h3>
      <p className="mt-1 text-xs leading-relaxed text-ink-3">
        {tr(
          locale,
          '每天第一次打开时存一份，恢复备份和清空之前也会存。只放在这台设备上。',
          'One is kept each day you open the app, and before a restore or a clear. They stay on this device.',
        )}
      </p>
      {entries.length === 0 ? (
        <p className="mt-3 text-sm text-ink-2">{tr(locale, '记上几条，明天打开时就有第一份。', 'Log a few things. The first copy is made when you open the app tomorrow.')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {(all ? entries : entries.slice(0, 3)).map((e) => {
            const diff = e.records - now;
            return (
              <li key={e.key} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-sm text-ink">{label(e)}</div>
                  <div className="text-xs text-ink-3">
                    {e.reason !== 'daily' && tr(locale, `${REASON[e.reason].zh}，`, `${REASON[e.reason].en}, `)}
                    {tr(locale, `${e.records.toLocaleString()} 条`, `${e.records.toLocaleString()} records`)}
                    {diff !== 0 && tr(locale, `，比现在${diff > 0 ? '多' : '少'} ${Math.abs(diff).toLocaleString()} 条`, `, ${Math.abs(diff).toLocaleString()} ${diff > 0 ? 'more' : 'fewer'} than now`)}
                  </div>
                </div>
                <Button size="sm" variant="subtle" onClick={() => void goBack(e)}>{tr(locale, '回到这一份', 'Go back to it')}</Button>
              </li>
            );
          })}
        </ul>
      )}
      {entries.length > 3 && (
        <Button size="sm" variant="ghost" className="-ml-3.5 mt-1" onClick={() => setAll((v) => !v)}>
          {all ? tr(locale, '收起', 'Less') : tr(locale, `更早的 ${entries.length - 3} 份`, `${entries.length - 3} older`)}
        </Button>
      )}
    </div>
  );
}
