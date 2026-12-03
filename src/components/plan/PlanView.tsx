import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Database,
  Download,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Timer,
  Upload,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {
  buildFoodCsv,
  buildWeightCsv,
  inspectStorageHealth,
} from '@/lib/pwaAndStorage';
import {
  decryptBackupJson,
  encryptBackupJson,
  inspectVaultStatus,
  isEncryptedBackupJson,
  type VaultStatus,
} from '@/lib/durableStorage';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useHealthStore } from '@/store/useHealthStore';
import { tr } from '@/lib/i18n';
import {
  ACTIVITY_MULTIPLIERS,
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
} from '@/lib/nutrition';
import { WEEKDAY_KEYS, WEEKDAY_LABELS_ZH, toLocalIsoDate } from '@/lib/date';
import type {
  ActivityLevel,
  BmrAlgorithm,
  FastingProtocol,
  Gender,
  WeekdayKey,
} from '@/types/health';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import { CloudSyncCard } from '@/components/plan/CloudSyncCard';

const BMR_OPTIONS: { id: BmrAlgorithm; name: string; desc: string }[] = [
  { id: 'mifflin', name: 'Mifflin-St Jeor', desc: '现代临床研究最推荐的通用标准' },
  { id: 'katch', name: 'Katch-McArdle', desc: '基于体脂率与瘦体重，适合健身人群' },
  { id: 'cunningham', name: 'Cunningham', desc: '适合肌肉量较高的高活跃训练者' },
  { id: 'harris', name: 'Revised Harris-Benedict', desc: '经典修订代谢估算公式' },
];

const CYCLING_PRESETS: { name: string; desc: string; offsets: Record<WeekdayKey, number> }[] = [
  {
    name: '训练日高碳循环',
    desc: '周二/周四/周六练后加碳，其余日稳步制造缺口',
    offsets: { mon: -80, tue: 100, wed: -80, thu: 100, fri: -100, sat: 160, sun: -100 },
  },
  {
    name: '周末弹性聚餐模式',
    desc: '周一至周五各省 90 kcal，给周六周日留足 +225 kcal 社交空间',
    offsets: { mon: -90, tue: -90, wed: -90, thu: -90, fri: -90, sat: 250, sun: 200 },
  },
  {
    name: '每日均衡控卡',
    desc: '每天目标完全一致，最简单省心',
    offsets: { mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0, sun: 0 },
  },
];

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function PlanView() {
  const profile = useHealthStore((s) => s.profile);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const weightUnit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setWeightUnit = useHealthStore((s) => s.setWeightUnit);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const updateProfile = useHealthStore((s) => s.updateProfile);
  const exportJsonBackup = useHealthStore((s) => s.exportJsonBackup);
  const importJsonBackup = useHealthStore((s) => s.importJsonBackup);
  const loadDemoData = useHealthStore((s) => s.loadDemoData);
  const setOnboardingOpen = useHealthStore((s) => s.setOnboardingOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const showToast = useHealthStore((s) => s.showToast);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [vaultStatus, setVaultStatus] = useState<VaultStatus | null>(null);
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [pendingEncryptedRaw, setPendingEncryptedRaw] = useState<string | null>(null);
  const [decryptPassphrase, setDecryptPassphrase] = useState('');
  const todayIso = toLocalIsoDate();

  useEffect(() => {
    void inspectVaultStatus().then(setVaultStatus);
  }, [foodLogs.length, weightLogs.length]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const storageHealth = useMemo(
    () => inspectStorageHealth({ foodLogs, weightLogs, exerciseLogs, waterLogs, sleepLogs }),
    [foodLogs, weightLogs, exerciseLogs, waterLogs, sleepLogs],
  );

  const weightSeries = useMemo(() => computeWeightTrendSeries(weightLogs), [weightLogs]);
  const currentWeightKg = weightSeries[weightSeries.length - 1]?.trendKg ?? profile.startWeightKg;

  const basePlan = useMemo(
    () => calculateDailyTargetPlan(profile, currentWeightKg, todayIso, 0),
    [profile, currentWeightKg, todayIso],
  );

  const cyclingPreview = useMemo(() => {
    return WEEKDAY_KEYS.map((wk) => {
      const offset = profile.calorieCyclingEnabled ? profile.calorieCyclingOffsets[wk] ?? 0 : 0;
      const kcal = Math.max(1200, basePlan.baseCalories + offset);
      return {
        key: wk,
        label: WEEKDAY_LABELS_ZH[wk],
        kcal,
        offset,
      };
    });
  }, [profile.calorieCyclingEnabled, profile.calorieCyclingOffsets, basePlan.baseCalories]);

  const weeklyCycleNetOffset = WEEKDAY_KEYS.reduce(
    (sum, wk) => sum + (profile.calorieCyclingOffsets[wk] ?? 0),
    0,
  );

  const downloadFile = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    downloadFile(exportJsonBackup(), `leanpulse-backup-${todayIso}.json`, 'application/json');
    showToast('已导出 JSON 备份（自动不含 API Key）');
  };

  const handleExportEncrypted = async () => {
    if (backupPassphrase.trim().length < 4) {
      showToast('请先输入至少 4 位加密口令，用于保护跨设备备份文件');
      return;
    }
    try {
      const encrypted = await encryptBackupJson(exportJsonBackup(), backupPassphrase.trim());
      downloadFile(
        encrypted,
        `leanpulse-vault-${todayIso}.enc.json`,
        'application/json',
      );
      setBackupPassphrase('');
      showToast('已导出 AES-256 加密备份（不含 API Key，可安全发微信跨端迁移）');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '加密导出失败');
    }
  };

  const handleDecryptAndImport = async () => {
    if (!pendingEncryptedRaw) return;
    try {
      const plain = await decryptBackupJson(pendingEncryptedRaw, decryptPassphrase.trim());
      const res = importJsonBackup(plain);
      if (!res.ok) {
        showToast(res.error ?? '解密后校验失败');
        return;
      }
      setPendingEncryptedRaw(null);
      setDecryptPassphrase('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '解密失败，请检查口令');
    }
  };

  const handleExportCsv = () => {
    downloadFile(buildFoodCsv(foodLogs), `leanpulse-food-diary-${todayIso}.csv`, 'text/csv;charset=utf-8');
    showToast('已导出饮食明细 CSV 表格');
  };

  const handleExportWeightCsv = () => {
    downloadFile(buildWeightCsv(weightSeries), `leanpulse-weight-trend-${todayIso}.csv`, 'text/csv;charset=utf-8');
    showToast('已导出体重与 EMA 趋势 CSV 表格');
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      showToast('已安装 LeanPulse 到主屏幕 / 桌面！');
    }
    setInstallPrompt(null);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rawText = String(reader.result ?? '');
      if (isEncryptedBackupJson(rawText)) {
        setPendingEncryptedRaw(rawText);
        setDecryptPassphrase('');
        showToast('检测到 AES-256 加密备份，请输入口令解锁导入');
        return;
      }
      const res = importJsonBackup(rawText);
      if (!res.ok) showToast(res.error ?? '导入失败');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Personal Body Metrics & Transparent BMR Formula */}
        <Card className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-emerald-500" />
              <h1 className="text-base font-bold text-[var(--text-primary)]">
                {tr(locale, '个人身体参数与科学计算引擎', 'Body Profile & Metabolic Engine')}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-500/10 p-1 text-xs">
                <span className="whitespace-nowrap px-1.5 text-[11px] text-[var(--text-muted)]">体重单位:</span>
                {(
                  [
                    { id: 'kg', label: '公斤 kg' },
                    { id: 'jin', label: '斤' },
                    { id: 'lbs', label: '磅 lbs' },
                  ] as const
                ).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setWeightUnit(u.id)}
                    className={`cursor-pointer whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold transition ${
                      weightUnit === u.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {u.label}
                  </button>
                ))}
              </div>
              <Badge tone="emerald">实时联动</Badge>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">称呼</label>
              <input
                value={profile.name}
                onChange={(e) => updateProfile({ name: e.target.value })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">生理性别</label>
              <select
                value={profile.gender}
                onChange={(e) => updateProfile({ gender: e.target.value as Gender })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm"
              >
                <option value="male">男</option>
                <option value="female">女</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">年龄</label>
              <input
                type="number"
                value={profile.age}
                onChange={(e) => updateProfile({ age: Math.max(14, Number(e.target.value) || 25) })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">身高 (cm)</label>
              <input
                type="number"
                value={profile.heightCm}
                onChange={(e) => updateProfile({ heightCm: Math.max(120, Number(e.target.value) || 170) })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">目标体重 (kg)</label>
              <input
                type="number"
                step="0.5"
                value={profile.targetWeightKg}
                onChange={(e) => updateProfile({ targetWeightKg: Math.max(35, Number(e.target.value) || 65) })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">体脂率 % (选填)</label>
              <input
                type="number"
                step="0.5"
                value={profile.bodyFatPct ?? ''}
                placeholder="例如 22"
                onChange={(e) =>
                  updateProfile({ bodyFatPct: e.target.value ? Number(e.target.value) : null })
                }
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">每日饮水目标 (ml)</label>
              <input
                type="number"
                step="100"
                value={profile.waterTargetMl}
                onChange={(e) => updateProfile({ waterTargetMl: Math.max(1000, Number(e.target.value) || 2000) })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">每日步数目标</label>
              <input
                type="number"
                step="500"
                value={profile.stepTarget}
                onChange={(e) => updateProfile({ stepTarget: Math.max(2000, Number(e.target.value) || 8000) })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Activity Level & Weekly Pace */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                日常活动系数
              </label>
              <select
                value={profile.activityLevel}
                onChange={(e) => updateProfile({ activityLevel: e.target.value as ActivityLevel })}
                className="lp-surface-2 w-full rounded-xl px-3 py-2.5 text-sm"
              >
                {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).map((k) => (
                  <option key={k} value={k}>
                    {ACTIVITY_MULTIPLIERS[k].labelZh} (×{ACTIVITY_MULTIPLIERS[k].factor})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">周度目标速率</span>
                <span className="font-bold tabular-nums text-emerald-500">
                  {profile.weeklyRateKg > 0 ? `+${profile.weeklyRateKg}` : profile.weeklyRateKg} kg/周
                </span>
              </div>
              <input
                type="range"
                min={-0.8}
                max={0.3}
                step={0.05}
                value={profile.weeklyRateKg}
                onChange={(e) => updateProfile({ weeklyRateKg: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                <span>积极减脂 -0.8</span>
                <span>黄金 -0.5</span>
                <span>维持 0</span>
                <span>增肌 +0.3</span>
              </div>
            </div>
          </div>

          {/* Macro & Exercise Eat-Back Controls */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="lp-surface-2 rounded-xl p-3">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">蛋白质系数 (保肌)</span>
                <strong className="tabular-nums text-cyan-500">{profile.proteinPerKg.toFixed(1)} g/kg</strong>
              </div>
              <input
                type="range"
                min={1.2}
                max={2.4}
                step={0.1}
                value={profile.proteinPerKg}
                onChange={(e) => updateProfile({ proteinPerKg: Number(e.target.value) })}
                className="mt-2 w-full accent-cyan-500"
              />
            </div>

            <div className="lp-surface-2 rounded-xl p-3">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">运动消耗回补饮食比例</span>
                <strong className="tabular-nums text-amber-500">
                  {Math.round(profile.exerciseEatBackRatio * 100)}%
                </strong>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={profile.exerciseEatBackRatio}
                onChange={(e) => updateProfile({ exerciseEatBackRatio: Number(e.target.value) })}
                className="mt-2 w-full accent-amber-500"
              />
            </div>
          </div>

          {/* BMR Formula Selector + Live Math Verification */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Calculator className="h-3.5 w-3.5 text-emerald-500" />
              基础代谢 BMR 算法选择（透明公式）
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BMR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateProfile({ bmrAlgorithm: opt.id })}
                  className={`cursor-pointer rounded-xl border p-2.5 text-left transition ${
                    profile.bmrAlgorithm === opt.id
                      ? 'border-emerald-500 bg-emerald-500/12'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{opt.name}</div>
                  <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{opt.desc}</div>
                </button>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-emerald-500/8 p-3 text-xs">
              <div className="font-mono text-[11px] text-[var(--text-primary)]">
                {basePlan.bmrCalc.mathSteps}
              </div>
              {basePlan.bmrCalc.fallbackNotice && (
                <div className="mt-1 text-[11px] text-amber-500">
                  {basePlan.bmrCalc.fallbackNotice}
                </div>
              )}
              {profile.calibratedTdee && (
                <div className="mt-2 flex items-center justify-between border-t border-emerald-500/20 pt-2">
                  <span className="text-emerald-600 dark:text-emerald-300">
                    当前使用实测自适应 TDEE：{profile.calibratedTdee} kcal
                  </span>
                  <button
                    type="button"
                    onClick={() => updateProfile({ calibratedTdee: null })}
                    className="cursor-pointer text-[11px] underline hover:text-emerald-400"
                  >
                    恢复公式估算
                  </button>
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Right: Cloud Sync + Fasting Protocol + Data Sovereignty */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          <CloudSyncCard />

          <Card>
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-amber-500" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">轻断食节律方案</h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              选择最适合自己作息的进食窗口，不必硬撑，循序渐进更易坚持
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  { id: '14:10', desc: '新手友好 · 晚8点至次日10点' },
                  { id: '16:8', desc: '经典黄金 · 晚8点至次日12点' },
                  { id: '18:6', desc: '进阶高效 · 每日两餐集中营养' },
                  { id: '20:4', desc: '高阶节律 · 仅限适应者偶尔使用' },
                ] as { id: FastingProtocol; desc: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updateProfile({ fastingProtocol: p.id })}
                  className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                    profile.fastingProtocol === p.id
                      ? 'border-amber-500 bg-amber-500/12'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)]'
                  }`}
                >
                  <div className="text-sm font-bold text-[var(--text-primary)]">{p.id}</div>
                  <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{p.desc}</div>
                </button>
              ))}
            </div>
          </Card>

          <Card className="flex-1">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-cyan-500" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                数据主权与隐私备份 (Local-First)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              数据 <strong>100% 存储在你的本机（无云端服务器）</strong>，内置 LocalStorage + IndexedDB 双层防丢镜像；所有备份文件均强制剔除 DeepSeek API Key，杜绝泄露。
            </p>

            {/* Storage Health & Dual-Layer Vault Diagnostics */}
            <div className="lp-surface-2 mt-3.5 space-y-2.5 rounded-xl p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <HardDrive className="h-3.5 w-3.5 text-emerald-500" />
                  本机双保险存储（非云端）
                </span>
                <span className="tabular-nums text-[11px] text-[var(--text-muted)]">
                  本机占用 <strong className="text-[var(--text-primary)]">{storageHealth.kbUsed} KB</strong> · 共{' '}
                  {storageHealth.totalRecords} 条记录
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5 text-[10px]">
                <Badge tone="emerald">
                  <ShieldCheck className="mr-0.5 inline h-3 w-3" />
                  导出强制剔除 API Key
                </Badge>
                <Badge tone="cyan">
                  <WifiOff className="mr-0.5 inline h-3 w-3" />
                  {vaultStatus?.indexedDbReady ? 'IndexedDB 灾备镜像已开启' : '本机持久存储'}
                </Badge>
                {vaultStatus?.persistedByOs && (
                  <Badge tone="emerald">系统防清理已授权</Badge>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-0.5">
                {installPrompt && (
                  <Button size="sm" variant="primary" className="flex-1" onClick={handleInstallPwa}>
                    <Smartphone className="h-3.5 w-3.5" />
                    一键安装到桌面
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="subtle"
                  className="flex-1"
                  onClick={() => setIphoneGuideOpen(true)}
                >
                  <Smartphone className="h-3.5 w-3.5 text-emerald-500" />
                  多端下载 (.exe/.apk/iOS) &amp; 检查更新
                </Button>
              </div>
            </div>

            {/* AES-256 Encrypted Cross-Device Transfer Box */}
            <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/6 p-3 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Lock className="h-3.5 w-3.5 text-emerald-500" />
                AES-256 加密跨设备迁移（电脑 ↔ 安卓 ↔ iPhone）
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                设一个口令把记录加密成密文文件，通过微信/网盘发到另一台手机导入也不怕隐私泄露。
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  type="password"
                  value={backupPassphrase}
                  onChange={(e) => setBackupPassphrase(e.target.value)}
                  placeholder="设置加密口令（至少4位）"
                  className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                />
                <Button size="sm" onClick={handleExportEncrypted}>
                  <Lock className="h-3.5 w-3.5" />
                  导出加密备份
                </Button>
              </div>

              {pendingEncryptedRaw && (
                <div className="mt-2.5 flex flex-col gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 p-2.5 sm:flex-row">
                  <input
                    type="password"
                    value={decryptPassphrase}
                    onChange={(e) => setDecryptPassphrase(e.target.value)}
                    placeholder="输入该加密备份的解锁口令..."
                    className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex gap-1.5">
                    <Button size="sm" onClick={handleDecryptAndImport}>
                      解密恢复
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setPendingEncryptedRaw(null);
                        setDecryptPassphrase('');
                      }}
                    >
                      取消
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <Button variant="subtle" onClick={handleExportJson}>
                  <Download className="h-4 w-4 text-emerald-500" />
                  导出 JSON 备份
                </Button>
                <Button variant="subtle" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-4 w-4 text-cyan-500" />
                  导入 JSON 恢复
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="subtle" onClick={handleExportCsv}>
                  <Download className="h-4 w-4 text-amber-500" />
                  导出饮食 CSV
                </Button>
                <Button variant="subtle" onClick={handleExportWeightCsv}>
                  <Download className="h-4 w-4 text-violet-400" />
                  导出体重 CSV
                </Button>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-3">
                <div className="flex flex-col gap-2">
                  <Button variant="primary" className="w-full" onClick={() => setOnboardingOpen(true)}>
                    <UserCheck className="h-4 w-4" />
                    重置为我的个人档案
                  </Button>
                  <Button variant="ghost" className="w-full" onClick={loadDemoData}>
                    <RefreshCw className="h-4 w-4" />
                    载入 84 天减脂示范数据
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      {/* Row 2: Visual 7-Day Calorie Cycling Scheduler */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                碳循环 / 每周弹性热量排班 (Calorie Cycling)
              </h2>
              <Badge tone={Math.abs(weeklyCycleNetOffset) <= 100 ? 'emerald' : 'amber'}>
                周净偏移 {weeklyCycleNetOffset >= 0 ? `+${weeklyCycleNetOffset}` : weeklyCycleNetOffset} kcal
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              给训练日或周末聚餐多留一点碳水预算，工作日微调平衡，总周缺口不变但坚持度暴增！
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={profile.calorieCyclingEnabled}
              onChange={(e) => updateProfile({ calorieCyclingEnabled: e.target.checked })}
              className="h-4 w-4 accent-emerald-500"
            />
            启用碳循环排班
          </label>
        </div>

        {/* Preset pills */}
        <div className="mt-3 flex flex-wrap gap-2">
          {CYCLING_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() =>
                updateProfile({
                  calorieCyclingEnabled: true,
                  calorieCyclingOffsets: preset.offsets,
                })
              }
              className="lp-surface-2 cursor-pointer rounded-xl px-3 py-1.5 text-left transition hover:border-emerald-500/45"
            >
              <div className="text-xs font-semibold text-[var(--text-primary)]">{preset.name}</div>
              <div className="text-[10px] text-[var(--text-muted)]">{preset.desc}</div>
            </button>
          ))}
        </div>

        {/* Bar chart + 7 sliders */}
        <div className="mt-5 grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
          <div className="h-52 w-full lg:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={cyclingPreview} margin={{ top: 10, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                <XAxis dataKey="label" tick={{ fill: 'var(--chart-axis)', fontSize: 11 }} />
                <YAxis domain={[1000, 'auto']} tick={{ fill: 'var(--chart-axis)', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--tooltip-bg)',
                    border: '1px solid var(--border-strong)',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="kcal" name="当日热量目标 (kcal)" radius={[8, 8, 0, 0]} maxBarSize={32}>
                  {cyclingPreview.map((d) => (
                    <Cell
                      key={d.key}
                      fill={d.offset > 0 ? '#06b6d4' : d.offset < 0 ? '#10b981' : '#64748b'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7">
            {WEEKDAY_KEYS.map((wk) => {
              const val = profile.calorieCyclingOffsets[wk] ?? 0;
              const kcal = Math.max(1200, basePlan.baseCalories + (profile.calorieCyclingEnabled ? val : 0));
              return (
                <div key={wk} className="lp-surface-2 rounded-xl px-3 py-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      {WEEKDAY_LABELS_ZH[wk]}
                    </span>
                    <span className="tabular-nums text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">{kcal}</strong> kcal (
                      <span className={val > 0 ? 'text-cyan-500' : val < 0 ? 'text-emerald-500' : ''}>
                        {val >= 0 ? `+${val}` : val}
                      </span>
                      )
                    </span>
                  </div>
                  <input
                    type="range"
                    disabled={!profile.calorieCyclingEnabled}
                    min={-250}
                    max={300}
                    step={10}
                    value={val}
                    onChange={(e) =>
                      updateProfile({
                        calorieCyclingOffsets: {
                          ...profile.calorieCyclingOffsets,
                          [wk]: Number(e.target.value),
                        },
                      })
                    }
                    className="mt-1.5 w-full accent-emerald-500 disabled:opacity-40"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </Card>
    </div>
  );
}
