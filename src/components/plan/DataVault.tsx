import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { decryptBackupJson, encryptBackupJson, inspectVaultStatus, isEncryptedBackupJson, type VaultStatus } from '@/lib/durableStorage';
import { countRecords } from '@/lib/archive';
import { toLocalIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { buildFoodCsv, buildWeightCsv, inspectStorageHealth } from '@/lib/pwaAndStorage';
import { useWeightSeries } from '@/lib/useDayData';
import { useSaveFile } from '@/lib/useSaveFile';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { stopCloudSync } from '@/lib/stopSync';
import { ArchiveList } from './ArchiveList';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function DataVault() {
  const locale = useLocale();
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const exportJsonBackup = useHealthStore((s) => s.exportJsonBackup);
  const importJsonBackup = useHealthStore((s) => s.importJsonBackup);
  const loadDemoData = useHealthStore((s) => s.loadDemoData);
  const setOnboardingOpen = useHealthStore((s) => s.setOnboardingOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const syncing = useHealthStore((s) => s.cloudSyncEnabled);
  const showToast = useHealthStore((s) => s.showToast);
  const save = useSaveFile();
  const series = useWeightSeries();

  const fileRef = useRef<HTMLInputElement>(null);
  const [install, setInstall] = useState<BeforeInstallPromptEvent | null>(null);
  const [vault, setVault] = useState<VaultStatus | null>(null);
  const [pass, setPass] = useState('');
  const [locked, setLocked] = useState<string | null>(null);
  const [unlockPass, setUnlockPass] = useState('');
  const [confirm, setConfirm] = useState<'demo' | 'fresh' | null>(null);
  const today = toLocalIsoDate();

  useEffect(() => {
    void inspectVaultStatus().then(setVault);
  }, [foodLogs.length, weightLogs.length]);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setInstall(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', on);
    return () => window.removeEventListener('beforeinstallprompt', on);
  }, []);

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
      const sealed = await encryptBackupJson(exportJsonBackup(), pass.trim());
      const done = tr(locale, '加密备份已保存', 'Encrypted backup saved');
      const note = tr(locale, '口令要记好，丢了就打不开', 'Without the passphrase it cannot be opened');
      if (await save(sealed, `leanpulse-vault-${today}.enc.json`, 'application/json', done, note)) setPass('');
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
    void file.text().then((raw) => {
      if (isEncryptedBackupJson(raw)) {
        setLocked(raw);
        setUnlockPass('');
        return;
      }
      const res = importJsonBackup(raw);
      if (!res.ok) showToast(res.error ?? tr(locale, '导入没成功', 'Import failed'));
    });
  };

  const total = countRecords(useHealthStore.getState());

  return (
    <Card className="min-w-0">
      <PanelTitle zh="备份" en="Backup" />
      <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
        {tr(
          locale,
          `记录存在这台设备上，现在有 ${total.toLocaleString()} 条，占 ${health.kbUsed} KB${vault?.indexedDbReady ? '，另有一份自动副本' : ''}。导出的文件里不含 AI 的 Key。`,
          `Your ${total.toLocaleString()} records (${health.kbUsed} KB) live on this device${vault?.indexedDbReady ? ', with an automatic second copy' : ''}. Exports never include your AI key.`,
        )}
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="subtle" onClick={() => void save(exportJsonBackup(), `leanpulse-backup-${today}.json`, 'application/json', tr(locale, '备份已保存', 'Backup saved'))}>
          {tr(locale, '导出备份', 'Export backup')}
        </Button>
        <Button variant="subtle" onClick={() => fileRef.current?.click()}>{tr(locale, '从备份恢复', 'Restore backup')}</Button>
        <Button variant="subtle" onClick={() => void save(buildFoodCsv(foodLogs, locale), `leanpulse-food-diary-${today}.csv`, 'text/csv;charset=utf-8', tr(locale, '饮食表格已保存', 'Food table saved'))}>
          {tr(locale, '饮食表格', 'Food CSV')}
        </Button>
        <Button variant="subtle" onClick={() => void save(buildWeightCsv(series, locale), `leanpulse-weight-trend-${today}.csv`, 'text/csv;charset=utf-8', tr(locale, '体重表格已保存', 'Weight table saved'))}>
          {tr(locale, '体重表格', 'Weight CSV')}
        </Button>
        <input ref={fileRef} type="file" accept="application/json" onChange={onFile} className="hidden" />
      </div>

      {locked && (
        <form className="fade-in mt-4 rounded-2xl bg-canvas p-4" onSubmit={(e) => { e.preventDefault(); void unlock(); }}>
          <p className="text-sm text-ink">{tr(locale, '这份备份加了密，输入当时的口令：', 'This backup is encrypted. Enter its passphrase:')}</p>
          <div className="mt-2 flex gap-2">
            <input type="password" autoFocus value={unlockPass} onChange={(e) => setUnlockPass(e.target.value)} aria-label={tr(locale, '备份口令', 'Backup passphrase')} className="lp-field h-10 min-w-0 flex-1 rounded-xl px-3 text-sm" />
            <Button type="submit">{tr(locale, '恢复', 'Restore')}</Button>
            <Button variant="ghost" onClick={() => setLocked(null)}>{tr(locale, '取消', 'Cancel')}</Button>
          </div>
        </form>
      )}

      {!isDemo && <ArchiveList />}

      <form className="mt-6 border-t border-line pt-5" onSubmit={(e) => { e.preventDefault(); void exportEncrypted(); }}>
        <p className="text-sm text-ink">{tr(locale, '要发微信或放网盘，先加密', 'Encrypt before you send it anywhere')}</p>
        <div className="mt-2 flex gap-2">
          <input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder={tr(locale, '设一个口令，至少 4 位', 'Passphrase, 4+ characters')} className="lp-field h-10 min-w-0 flex-1 rounded-xl px-3 text-sm" />
          <Button type="submit" variant="subtle">{tr(locale, '导出加密备份', 'Export encrypted')}</Button>
        </div>
      </form>

      <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
        {install && (
          <Button
            onClick={async () => {
              await install.prompt();
              await install.userChoice;
              setInstall(null);
            }}
          >
            {tr(locale, '安装到桌面', 'Install app')}
          </Button>
        )}
        <Button variant="subtle" onClick={() => setIphoneGuideOpen(true)}>{tr(locale, '下载手机和电脑版', 'Get the apps')}</Button>
      </div>

      <div className="mt-6 border-t border-line pt-5">
        {confirm ? (
          <div className="fade-in rounded-2xl bg-chili/12 p-4">
            <p className="text-sm leading-relaxed text-ink">
              {tr(locale, '这台设备上的记录会清掉。清掉之前会自动存一份，后悔了可以在“自动存档”里找回。', 'This clears the records on this device. A copy is kept first, so you can go back to it under Automatic copies.')}
              {syncing && tr(locale, '同步会先停下来，云端和其他设备上的记录不受影响。', ' Sync stops first, so the cloud and your other devices keep their records.')}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="danger" onClick={() => { if (confirm === 'demo') { if (!syncing || stopCloudSync()) loadDemoData(); } else setOnboardingOpen(true); setConfirm(null); }}>
                {confirm === 'demo' ? tr(locale, '清掉并载入示范', 'Clear and load the sample') : tr(locale, '清掉并重新开始', 'Clear and start over')}
              </Button>
              <Button variant="ghost" onClick={() => setConfirm(null)}>{tr(locale, '不了', 'Keep my records')}</Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant={isDemo ? 'primary' : 'ghost'} onClick={() => (isDemo ? setOnboardingOpen(true) : setConfirm('fresh'))}>
              {isDemo ? tr(locale, '开始我的记录', 'Start mine') : tr(locale, '清空，重新开始', 'Clear and start over')}
            </Button>
            {!isDemo && <Button variant="ghost" onClick={() => setConfirm('demo')}>{tr(locale, '看示范数据', 'Load the sample')}</Button>}
          </div>
        )}
      </div>
    </Card>
  );
}
