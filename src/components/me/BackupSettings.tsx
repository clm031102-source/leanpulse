import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { downloadText as download } from '@/lib/download';
import { decryptBackupJson, encryptBackupJson, isEncryptedBackupJson } from '@/lib/durableStorage';
import { tr } from '@/lib/i18n';
import { buildFoodCsv, buildWeightCsv, inspectStorageHealth } from '@/lib/pwaAndStorage';
import { useWeightSeries } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Collapse, Fold } from '@/components/ui';

/** Take the diary out, bring one back in, or start again */
export function BackupSettings() {
  const locale = useLocale();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const exportJsonBackup = useHealthStore((s) => s.exportJsonBackup);
  const importJsonBackup = useHealthStore((s) => s.importJsonBackup);
  const loadDemoData = useHealthStore((s) => s.loadDemoData);
  const openSheet = useHealthStore((s) => s.openSheet);
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const showToast = useHealthStore((s) => s.showToast);
  const series = useWeightSeries();

  const fileRef = useRef<HTMLInputElement>(null);
  const [pass, setPass] = useState('');
  const [locked, setLocked] = useState<string | null>(null);
  const [unlockPass, setUnlockPass] = useState('');
  const [confirm, setConfirm] = useState<'demo' | 'fresh' | null>(null);
  const today = toLocalIsoDate();

  const health = useMemo(
    () => inspectStorageHealth({ foodLogs, weightLogs, exerciseLogs, waterLogs, sleepLogs }),
    [foodLogs, weightLogs, exerciseLogs, waterLogs, sleepLogs],
  );

  const exportEncrypted = async () => {
    if (pass.trim().length < 4) {
      showToast(tr(locale, '口令至少 4 位', 'Use at least 4 characters'));
      return;
    }
    try {
      download(await encryptBackupJson(exportJsonBackup(), pass.trim()), `leanpulse-vault-${today}.enc.json`, 'application/json');
      setPass('');
      showToast(tr(locale, '加密备份已保存。口令要记好，丢了就打不开', 'Encrypted backup saved. Without the passphrase it cannot be opened'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr(locale, '加密没成功', 'Encryption failed'));
    }
  };

  const unlock = async () => {
    if (!locked) return;
    try {
      const res = importJsonBackup(await decryptBackupJson(locked, unlockPass.trim()));
      if (!res.ok) {
        showToast(res.error ?? tr(locale, '备份内容不完整', 'The backup is incomplete'));
        return;
      }
      setLocked(null);
      setUnlockPass('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : tr(locale, '打不开，检查一下口令', 'Could not open it. Check the passphrase'));
    }
  };

  const onFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      showToast(tr(locale, '这个文件太大，不像是轻律的备份', 'That file is too large to be a LeanPulse backup'));
      return;
    }
    void file
      .text()
      .then((raw) => {
        if (isEncryptedBackupJson(raw)) {
          setLocked(raw);
          setUnlockPass('');
          return;
        }
        const res = importJsonBackup(raw);
        if (!res.ok) showToast(res.error ?? tr(locale, '导入没成功', 'Import failed'));
      })
      .catch(() => showToast(tr(locale, '文件读不出来', 'The file could not be read')));
  };

  return (
    <div className="min-w-0">
      <p className="max-w-[64ch] text-sm leading-relaxed text-ink-2">
        {tr(
          locale,
          `记录存在这台设备上，现在有 ${health.totalRecords.toLocaleString()} 条，另有一份自动副本防止丢失。导出的文件里不含 AI 的 Key。`,
          `Your ${health.totalRecords.toLocaleString()} records live on this device, with an automatic second copy. Exports never include your AI key.`,
        )}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button variant="subtle" onClick={() => { download(exportJsonBackup(), `leanpulse-backup-${today}.json`, 'application/json'); showToast(tr(locale, '备份已保存', 'Backup saved')); }}>
          {tr(locale, '导出备份', 'Export backup')}
        </Button>
        <Button variant="subtle" onClick={() => fileRef.current?.click()}>{tr(locale, '从备份恢复', 'Restore backup')}</Button>
        <Button variant="subtle" onClick={() => { download(buildFoodCsv(foodLogs), `leanpulse-food-diary-${today}.csv`, 'text/csv;charset=utf-8'); showToast(tr(locale, '饮食表格已保存', 'Food table saved')); }}>
          {tr(locale, '饮食表格', 'Food CSV')}
        </Button>
        <Button variant="subtle" onClick={() => { download(buildWeightCsv(series), `leanpulse-weight-trend-${today}.csv`, 'text/csv;charset=utf-8'); showToast(tr(locale, '体重表格已保存', 'Weight table saved')); }}>
          {tr(locale, '体重表格', 'Weight CSV')}
        </Button>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={onFile} className="hidden" aria-label={tr(locale, '选择备份文件', 'Choose a backup file')} />
      </div>

      <Collapse open={locked !== null}>
        <form className="mt-4 rounded-2xl bg-ink/6 p-4" onSubmit={(e) => { e.preventDefault(); void unlock(); }}>
          <p className="text-sm text-ink">{tr(locale, '这份备份加了密，输入当时的口令：', 'This backup is encrypted. Enter its passphrase:')}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input type="password" value={unlockPass} onChange={(e) => setUnlockPass(e.target.value)} aria-label={tr(locale, '备份口令', 'Backup passphrase')} className="lp-field h-11 min-w-0 flex-1 basis-40 rounded-xl px-3 text-base" />
            <Button type="submit">{tr(locale, '恢复', 'Restore')}</Button>
            <Button variant="ghost" onClick={() => setLocked(null)}>{tr(locale, '取消', 'Cancel')}</Button>
          </div>
        </form>
      </Collapse>

      <Fold className="mt-5" summaryClassName="w-auto justify-start gap-1.5" summary={tr(locale, '要发微信或放网盘，先加密', 'Encrypt it before sending it anywhere')}>
        <form className="flex flex-wrap gap-2 pt-3" onSubmit={(e) => { e.preventDefault(); void exportEncrypted(); }}>
          <input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={tr(locale, '设一个口令，至少 4 位', 'Passphrase, 4+ characters')} aria-label={tr(locale, '加密口令', 'Encryption passphrase')} className="lp-field h-11 min-w-0 flex-1 basis-48 rounded-xl px-3 text-base" />
          <Button type="submit" variant="subtle">{tr(locale, '导出加密备份', 'Export encrypted')}</Button>
        </form>
      </Fold>

      <div className="mt-5 border-t border-line pt-4">
        {isDemo ? (
          <Button onClick={() => openSheet({ kind: 'setup' })}>{tr(locale, '开始我的记录', 'Start my own diary')}</Button>
        ) : (
          <div className="-ml-3.5 flex flex-wrap">
            <Button variant="ghost" aria-expanded={confirm === 'fresh'} onClick={() => setConfirm(confirm === 'fresh' ? null : 'fresh')}>{tr(locale, '清空，重新开始', 'Clear and start over')}</Button>
            <Button variant="ghost" aria-expanded={confirm === 'demo'} onClick={() => setConfirm(confirm === 'demo' ? null : 'demo')}>{tr(locale, '看示范数据', 'Load the sample')}</Button>
          </div>
        )}
        <Collapse open={confirm !== null}>
          <div className="mt-2 rounded-2xl bg-chili/12 p-4">
            <p className="text-sm leading-relaxed text-ink">
              {tr(
                locale,
                '这台设备上现有的记录会被换掉。换完有几秒钟可以撤销，之后就找不回来了，先导出一份备份更稳妥。',
                'This replaces the records on this device. You get a few seconds to undo it, then they are gone. Export a backup first.',
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="danger"
                onClick={() => {
                  if (confirm === 'demo') loadDemoData();
                  else openSheet({ kind: 'setup' });
                  setConfirm(null);
                }}
              >
                {confirm === 'demo' ? tr(locale, '换成示范数据', 'Replace with the sample') : tr(locale, '重新填资料', 'Set up again')}
              </Button>
              <Button variant="ghost" onClick={() => setConfirm(null)}>{tr(locale, '不了', 'Keep my records')}</Button>
            </div>
          </div>
        </Collapse>
      </div>
    </div>
  );
}
