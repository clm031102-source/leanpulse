import { useEffect, useState } from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { downloadText } from '@/lib/download';
import { tr } from '@/lib/i18n';
import { getStorageIssue, onStorageIssue } from '@/lib/persistStorage';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button } from '@/components/ui';

/** Things the person has to know before they go on: sample data, or a device that cannot save */
export function Notices() {
  const locale = useLocale();
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const hidden = useHealthStore((s) => s.demoNoticeHidden);
  const dismiss = useHealthStore((s) => s.dismissDemoBanner);
  const openSheet = useHealthStore((s) => s.openSheet);
  const openMe = useHealthStore((s) => s.openMe);
  const exportJsonBackup = useHealthStore((s) => s.exportJsonBackup);
  const [issue, setIssue] = useState(getStorageIssue);
  useEffect(() => onStorageIssue(setIssue), []);

  if (issue) {
    return (
      <div role="alert" className="row-in flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] bg-brine/18 px-5 py-3 text-sm text-brine-t">
        <p className="min-w-0 flex-1 basis-64 leading-relaxed">
          {tr(
            locale,
            '这台设备现在存不进新的记录，多半是浏览器的存储满了或被限制。先导出一份备份，关掉页面前别再记新的。',
            'This device cannot save new records right now, usually because browser storage is full or blocked. Export a backup before closing the page.',
          )}
        </p>
        <Button size="sm" onClick={() => downloadText(exportJsonBackup(), `leanpulse-backup-${toLocalIsoDate()}.json`)}>
          {tr(locale, '导出备份', 'Export backup')}
        </Button>
      </div>
    );
  }
  if (!isDemo || hidden) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] bg-panel px-5 py-3 text-sm text-ink-2">
      <p className="min-w-0 flex-1 basis-64 leading-relaxed">
        {tr(
          locale,
          '这是一份示范记录，停在傍晚，方便你看全貌。随便点，不影响真实数据。',
          'This is a sample diary, paused in the late afternoon. Try anything; nothing real is touched.',
        )}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <Button size="sm" onClick={() => openSheet({ kind: 'setup' })}>{tr(locale, '开始我的记录', 'Start mine')}</Button>
        <Button size="sm" variant="ghost" onClick={() => openMe('sync')}>{tr(locale, '用口令找回', 'Restore')}</Button>
        <Button size="sm" variant="ghost" onClick={dismiss}>{tr(locale, '知道了', 'Got it')}</Button>
      </div>
    </div>
  );
}
