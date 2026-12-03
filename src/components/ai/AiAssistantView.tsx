import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Droplets,
  ExternalLink,
  Footprints,
  ImagePlus,
  KeyRound,
  Loader2,
  Moon,
  Scale,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  clearStoredApiKey,
  compressImageToDataUrl,
  loadAiConfig,
  maskApiKey,
  saveAiConfig,
  type AiScreenshotExtraction,
  type AiVisionConfig,
} from '@/lib/aiScreenshotImport';
import {
  sendAiCoachChatTurn,
  SEVEN_PHOTO_DEMO_REPLY,
  testAiConnection,
  type AiChatMessage,
  type ChatImageAttachment,
} from '@/lib/aiCoachChat';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
  sumMacros,
} from '@/lib/nutrition';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Badge, Button, Card } from '@/components/ui/Primitives';
import { RichChatText } from '@/components/ai/RichChatText';

const CHAT_STORAGE_KEY = 'leanpulse-ai-chat-history-v1';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function loadChatHistory(): AiChatMessage[] {
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AiChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveChatHistory(messages: AiChatMessage[]): void {
  try {
    // Store text + structured actions cleanly (strip bulky raw base64 from older persisted turns to keep storage light)
    const compact = messages.slice(-24).map((m) => ({
      ...m,
      images: m.images?.map((img) => ({ ...img, dataUrl: '' })),
    }));
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors
  }
}

function ActionConfirmCard({
  messageId,
  initialActions,
  committed,
  selectedDate,
  onCommitted,
}: {
  messageId: string;
  initialActions: AiScreenshotExtraction;
  committed?: boolean;
  selectedDate: string;
  onCommitted: (msgId: string) => void;
}) {
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);
  const addWeightLog = useHealthStore((s) => s.addWeightLog);
  const addBodyMeasurement = useHealthStore((s) => s.addBodyMeasurement);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const addWater = useHealthStore((s) => s.addWater);
  const upsertSleepLog = useHealthStore((s) => s.upsertSleepLog);
  const showToast = useHealthStore((s) => s.showToast);

  const [draft, setDraft] = useState<AiScreenshotExtraction>(initialActions);
  const [checkedFoodIdx, setCheckedFoodIdx] = useState<number[]>(() =>
    initialActions.foods.map((_, i) => i),
  );
  const [saveToCatalog, setSaveToCatalog] = useState(true);
  const [includeWeight, setIncludeWeight] = useState(Boolean(initialActions.weight));
  const [includeSteps, setIncludeSteps] = useState(Boolean(initialActions.steps));
  const [includeEx, setIncludeEx] = useState(initialActions.exercises.length > 0);
  const [includeWater, setIncludeWater] = useState(Boolean(initialActions.waterMl));
  const [includeSleep, setIncludeSleep] = useState(Boolean(initialActions.sleep));

  const updateFoodGrams = (idx: number, newGrams: number) => {
    const safeG = Math.max(5, Math.min(3000, Math.round(newGrams)));
    setDraft((prev) => {
      const target = prev.foods[idx];
      if (!target) return prev;
      const ratio = safeG / Math.max(1, target.grams);
      const updated = {
        ...target,
        grams: safeG,
        servingLabel: `${safeG}g`,
        calories: Math.round(target.calories * ratio),
        protein: Number((target.protein * ratio).toFixed(1)),
        carbs: Number((target.carbs * ratio).toFixed(1)),
        fat: Number((target.fat * ratio).toFixed(1)),
        fiber: Number((target.fiber * ratio).toFixed(1)),
      };
      return {
        ...prev,
        foods: prev.foods.map((f, i) => (i === idx ? updated : f)),
      };
    });
  };

  const updateFoodMeal = (idx: number, mealType: MealType) => {
    setDraft((prev) => ({
      ...prev,
      foods: prev.foods.map((f, i) => (i === idx ? { ...f, mealType } : f)),
    }));
  };

  const totalSelected =
    checkedFoodIdx.length +
    (includeWeight && draft.weight ? 1 : 0) +
    (includeSteps && draft.steps ? 1 : 0) +
    (includeEx ? draft.exercises.length : 0) +
    (includeWater && draft.waterMl ? 1 : 0) +
    (includeSleep && draft.sleep ? 1 : 0) +
    (draft.measurements ? 1 : 0);

  const totalKcal = checkedFoodIdx.reduce((s, idx) => s + (draft.foods[idx]?.calories ?? 0), 0);
  const totalProtein = checkedFoodIdx.reduce((s, idx) => s + (draft.foods[idx]?.protein ?? 0), 0);

  const handleCommit = () => {
    if (committed || totalSelected === 0) return;
    let count = 0;

    checkedFoodIdx.forEach((idx) => {
      const f = draft.foods[idx];
      if (!f) return;
      if (saveToCatalog && f.grams > 0) {
        const to100 = 100 / f.grams;
        addCustomFood({
          name: f.name,
          category: 'custom',
          caloriesPer100g: Math.round(f.calories * to100),
          proteinPer100g: Number((f.protein * to100).toFixed(1)),
          carbsPer100g: Number((f.carbs * to100).toFixed(1)),
          fatPer100g: Number((f.fat * to100).toFixed(1)),
          fiberPer100g: Number((f.fiber * to100).toFixed(1)),
          defaultServingName: f.servingLabel,
          defaultServingGrams: f.grams,
          tags: ['AI识图建库'],
        });
      }
      addFoodLog({
        date: selectedDate,
        mealType: f.mealType,
        name: f.name,
        grams: f.grams,
        servingLabel: f.servingLabel,
        calories: f.calories,
        protein: f.protein,
        carbs: f.carbs,
        fat: f.fat,
        fiber: f.fiber,
      });
      count++;
    });

    if (includeWeight && draft.weight) {
      addWeightLog({
        date: selectedDate,
        weightKg: draft.weight.weightKg,
        bodyFatPct: draft.weight.bodyFatPct,
        mood: draft.weight.mood ?? 'calm',
        note: draft.weight.note,
      });
      count++;
    }
    if (draft.measurements) {
      addBodyMeasurement({ date: selectedDate, ...draft.measurements });
      count++;
    }
    if (includeSteps && draft.steps) {
      setStepsForDate(selectedDate, draft.steps);
      count++;
    }
    if (includeEx) {
      for (const ex of draft.exercises) {
        addExerciseLog({
          date: selectedDate,
          name: ex.name,
          category: ex.category,
          durationMin: ex.durationMin,
          met: 5.0,
          caloriesBurned: ex.caloriesBurned,
          notes: 'AI 助手识别',
        });
        count++;
      }
    }
    if (includeWater && draft.waterMl) {
      addWater(selectedDate, draft.waterMl);
      count++;
    }
    if (includeSleep && draft.sleep) {
      upsertSleepLog({
        date: selectedDate,
        hours: draft.sleep.hours,
        quality: draft.sleep.quality,
        highSodium: draft.sleep.highSodium,
      });
      count++;
    }

    onCommitted(messageId);
    showToast(
      `已自动填入 ${count} 项数据到 ${selectedDate}${
        saveToCatalog && checkedFoodIdx.length > 0 ? '，并同步沉淀到自定义食物库！' : '！'
      }`,
    );
  };

  return (
    <div className="mt-3 min-w-0 max-w-full overflow-hidden rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-2.5 text-xs sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold text-emerald-500">
          <Sparkles className="h-3.5 w-3.5" />
          待填入系统明细（{selectedDate}）
        </div>
        {committed ? (
          <Badge tone="emerald">
            <CheckCircle2 className="h-3 w-3" /> 已自动入账
          </Badge>
        ) : (
          <span className="font-semibold tabular-nums text-[var(--text-primary)]">
            {totalKcal > 0 ? `${totalKcal} kcal · 蛋白 ${totalProtein.toFixed(1)}g` : `共 ${totalSelected} 项`}
          </span>
        )}
      </div>

      {/* Foods editable list */}
      {draft.foods.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {draft.foods.map((f, idx) => {
            const checked = checkedFoodIdx.includes(idx);
            return (
              <div
                key={idx}
                className="flex min-w-0 flex-col gap-2 rounded-xl bg-[var(--bg-surface)] px-2.5 py-2 sm:px-3 xl:flex-row xl:items-center xl:justify-between"
              >
                <button
                  type="button"
                  disabled={committed}
                  onClick={() =>
                    setCheckedFoodIdx((prev) =>
                      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                    )
                  }
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left disabled:cursor-default"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                        : 'border-[var(--border-strong)]'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <Utensils className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span className="truncate font-medium text-[var(--text-primary)]">{f.name}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums sm:justify-end">
                  <select
                    disabled={committed}
                    value={f.mealType}
                    onChange={(e) => updateFoodMeal(idx, e.target.value as MealType)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[11px]"
                  >
                    <option value="breakfast">早餐</option>
                    <option value="lunch">午餐</option>
                    <option value="dinner">晚餐</option>
                    <option value="snack">加餐</option>
                  </select>
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-0.5">
                    <input
                      type="number"
                      disabled={committed}
                      value={f.grams}
                      onChange={(e) => updateFoodGrams(idx, Number(e.target.value) || f.grams)}
                      aria-label={`${f.name} 克重`}
                      className="no-spinner w-12 bg-transparent pr-0.5 text-right text-[11px] font-semibold text-[var(--text-primary)] focus:outline-none"
                    />
                    <span className="text-[10px] text-[var(--text-muted)]">g</span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <span className="text-cyan-500">P {f.protein}g</span>
                    <span className="font-bold text-[var(--text-primary)]">{f.calories} kcal</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Other health metrics */}
      {(draft.weight || draft.steps || draft.exercises.length > 0 || draft.waterMl || draft.sleep) && (
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {draft.weight && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeWeight}
                onChange={(e) => setIncludeWeight(e.target.checked)}
                className="accent-emerald-500"
              />
              <Scale className="h-3.5 w-3.5 text-cyan-500" />
              <span>
                体重 <strong>{draft.weight.weightKg} kg</strong>
                {draft.weight.bodyFatPct ? ` · 体脂 ${draft.weight.bodyFatPct}%` : ''}
              </span>
            </label>
          )}
          {draft.steps && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeSteps}
                onChange={(e) => setIncludeSteps(e.target.checked)}
                className="accent-emerald-500"
              />
              <Footprints className="h-3.5 w-3.5 text-amber-500" />
              <span>
                步数 <strong>{draft.steps.toLocaleString()} 步</strong>
              </span>
            </label>
          )}
          {draft.exercises.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeEx}
                onChange={(e) => setIncludeEx(e.target.checked)}
                className="accent-emerald-500"
              />
              <Activity className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                {draft.exercises.map((e) => `${e.name} (${e.caloriesBurned}kcal)`).join(' / ')}
              </span>
            </label>
          )}
          {draft.waterMl && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeWater}
                onChange={(e) => setIncludeWater(e.target.checked)}
                className="accent-emerald-500"
              />
              <Droplets className="h-3.5 w-3.5 text-cyan-400" />
              <span>饮水 +{draft.waterMl} ml</span>
            </label>
          )}
          {draft.sleep && (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeSleep}
                onChange={(e) => setIncludeSleep(e.target.checked)}
                className="accent-emerald-500"
              />
              <Moon className="h-3.5 w-3.5 text-indigo-400" />
              <span>睡眠 {draft.sleep.hours} 小时</span>
            </label>
          )}
        </div>
      )}

      {!committed && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/20 pt-2.5">
          {draft.foods.length > 0 ? (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={saveToCatalog}
                onChange={(e) => setSaveToCatalog(e.target.checked)}
                className="accent-emerald-500"
              />
              同时存入我的食物库（下次直接打字不用再拍）
            </label>
          ) : (
            <span />
          )}
          <Button size="sm" disabled={totalSelected === 0} onClick={handleCommit}>
            <Sparkles className="h-3.5 w-3.5" />
            一键确认填入系统 ({totalSelected} 项)
          </Button>
        </div>
      )}
    </div>
  );
}

export function AiAssistantView() {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const dailySteps = useHealthStore((s) => s.dailySteps);
  const showToast = useHealthStore((s) => s.showToast);

  const [config, setConfig] = useState<AiVisionConfig>(() => loadAiConfig());
  const [showConfig, setShowConfig] = useState(() => !loadAiConfig().apiKey);
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<{
    ok: boolean;
    message: string;
    models?: string[];
  } | null>(null);

  const [messages, setMessages] = useState<AiChatMessage[]>(() => loadChatHistory());
  const [inputText, setInputText] = useState('');
  const [pendingImages, setPendingImages] = useState<ChatImageAttachment[]>([]);
  const [sending, setSending] = useState(false);

  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    saveChatHistory(messages);
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  // Live user health context injected into every AI conversation
  const healthContext = useMemo(() => {
    const series = computeWeightTrendSeries(weightLogs);
    const currentWeightKg = series[series.length - 1]?.trendKg ?? profile.startWeightKg;
    const weeklyTrendDeltaKg =
      series.length >= 2
        ? Number(
            (
              series[series.length - 1].trendKg -
              series[Math.max(0, series.length - 7)].trendKg
            ).toFixed(2),
          )
        : 0;
    const dayFoods = foodLogs.filter((f) => f.date === selectedDate);
    const macros = sumMacros(dayFoods);
    const exBurn = exerciseLogs
      .filter((e) => e.date === selectedDate)
      .reduce((s, e) => s + e.caloriesBurned, 0);
    const plan = calculateDailyTargetPlan(profile, currentWeightKg, selectedDate, exBurn);
    const waterMl = waterLogs
      .filter((w) => w.date === selectedDate)
      .reduce((s, w) => s + w.amountMl, 0);

    return {
      dateIso: selectedDate,
      userName: profile.name,
      currentWeightKg,
      targetWeightKg: profile.targetWeightKg,
      targetCalories: plan.targetCalories,
      consumedCalories: macros.calories,
      remainingCalories: plan.targetCalories - macros.calories,
      targetProteinG: plan.proteinG,
      consumedProteinG: macros.protein,
      remainingProteinG: Math.max(0, Math.round(plan.proteinG - macros.protein)),
      waterMl,
      waterTargetMl: profile.waterTargetMl,
      steps: dailySteps[selectedDate] ?? 0,
      weeklyTrendDeltaKg,
    };
  }, [selectedDate, profile, foodLogs, weightLogs, waterLogs, exerciseLogs, dailySteps]);

  const attachFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 9 - pendingImages.length);
    const batch = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      showToast('单条消息最多附带 9 张照片，已自动截取前 9 张');
    }

    const compressed: ChatImageAttachment[] = [];
    for (let i = 0; i < batch.length; i++) {
      try {
        const dataUrl = await compressImageToDataUrl(batch[i], 1280, 0.82);
        compressed.push({
          id: uid('img'),
          dataUrl,
          label: `图${pendingImages.length + i + 1}`,
        });
      } catch {
        // skip unreadable file
      }
    }

    setPendingImages((prev) =>
      [...prev, ...compressed].map((img, idx) => ({ ...img, label: `图${idx + 1}` })),
    );
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const files: File[] = [];
    for (const item of e.clipboardData.items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      await attachFiles(files);
    }
  };

  const removePendingImage = (id: string) => {
    setPendingImages((prev) =>
      prev.filter((i) => i.id !== id).map((img, idx) => ({ ...img, label: `图${idx + 1}` })),
    );
  };

  const handleSaveConfig = () => {
    saveAiConfig(config);
    setShowConfig(false);
    showToast(`已保存 ${config.model} 接口配置（密钥仅存本机）`);
  };

  const handleTestConn = async () => {
    saveAiConfig(config);
    setTestingConn(true);
    setConnStatus(null);
    const res = await testAiConnection(config);
    setConnStatus(res);
    setTestingConn(false);
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? inputText).trim();
    if (!text && pendingImages.length === 0) return;
    if (sending) return;

    const currentImgs = [...pendingImages];
    const userMsg: AiChatMessage = {
      id: uid('msg-u'),
      role: 'user',
      text: text || `请识别这 ${currentImgs.length} 张图并帮我自动填入数据`,
      images: currentImgs.length > 0 ? currentImgs : undefined,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setPendingImages([]);
    setSending(true);

    try {
      const { displayText, actions } = await sendAiCoachChatTurn({
        config,
        history: messages,
        newUserText: userMsg.text,
        newImages: currentImgs,
        healthContext,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: uid('msg-a'),
          role: 'assistant',
          text: displayText,
          actions,
          timestamp: Date.now(),
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '请求失败，请检查配置';
      setMessages((prev) => [
        ...prev,
        {
          id: uid('msg-e'),
          role: 'assistant',
          text: msg,
          isError: true,
          timestamp: Date.now(),
        },
      ]);
      if (msg.includes('API Key')) {
        setShowConfig(true);
      }
    } finally {
      setSending(false);
    }
  };

  const handleRun7PhotoDemo = () => {
    const uMsg: AiChatMessage = {
      id: uid('demo-u'),
      role: 'user',
      text: SEVEN_PHOTO_DEMO_REPLY.userPrompt,
      images: Array.from({ length: 7 }, (_, i) => ({
        id: `demo-img-${i + 1}`,
        dataUrl: '',
        label: `图${i + 1}`,
      })),
      timestamp: Date.now(),
    };
    const aMsg: AiChatMessage = {
      id: uid('demo-a'),
      role: 'assistant',
      text: SEVEN_PHOTO_DEMO_REPLY.displayText,
      actions: SEVEN_PHOTO_DEMO_REPLY.actions,
      timestamp: Date.now() + 1,
    };
    setMessages((prev) => [...prev, uMsg, aMsg]);
  };

  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === config.providerId) ?? AI_PROVIDER_PRESETS[0];

  return (
    <div className="flex flex-col gap-4">
      {/* Header Bar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-500 text-slate-950 shadow-md shadow-emerald-500/20">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-[var(--text-primary)]">
                  AI 减脂智能助手 · 多图识别 + 私人问答
                </h1>
                <Badge tone={config.apiKey.trim() ? 'emerald' : 'amber'}>
                  {activePreset.nameZh} · {config.model}
                </Badge>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                一次连发 1~9 张图（自动编为图1~图9，正背面营养表+电子秤自动配对换算 kJ→kcal），也支持随时问答
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="subtle" onClick={() => setShowConfig((v) => !v)}>
              <Settings2 className="h-3.5 w-3.5 text-emerald-500" />
              {config.apiKey.trim() ? 'API 设置' : '填入 DeepSeek Key'}
            </Button>
            {messages.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMessages([]);
                  showToast('已清空助手对话记录');
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </Button>
            )}
          </div>
        </div>

        {/* Live Context Strip */}
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-3 text-[11px] tabular-nums text-[var(--text-secondary)]">
          <span className="text-[var(--text-muted)]">已自动同步今日上下文：</span>
          <span>
            剩余预算 <strong className="text-emerald-500">{healthContext.remainingCalories} kcal</strong>
          </span>
          <span>·</span>
          <span>
            需补蛋白 <strong className="text-cyan-500">{healthContext.remainingProteinG}g</strong>
          </span>
          <span>·</span>
          <span>
            EMA 体重 <strong className="text-[var(--text-primary)]">{healthContext.currentWeightKg.toFixed(1)} kg</strong>
          </span>
        </div>

        {/* Collapsible DeepSeek API Config Panel */}
        {showConfig && (
          <div className="lp-surface-2 mt-3.5 space-y-3 rounded-2xl p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <KeyRound className="h-3.5 w-3.5 text-emerald-500" />
                配置多模态视觉大模型接口（支持 DeepSeek 官方直连）
              </span>
              {activePreset.docUrl && (
                <a
                  href={activePreset.docUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-500 hover:underline"
                >
                  去获取 API Key <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {AI_PROVIDER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    setConfig((prev) => ({
                      ...prev,
                      providerId: p.id,
                      baseUrl: p.baseUrl,
                      model: p.model,
                    }))
                  }
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    config.providerId === p.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p.nameZh}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">API Key</label>
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={activePreset.keyPlaceholder}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">视觉模型 ID</label>
                <input
                  value={config.model}
                  onChange={(e) => setConfig((prev) => ({ ...prev, model: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">API Base URL</label>
                <input
                  value={config.baseUrl}
                  onChange={(e) => setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            {connStatus && (
              <div
                className={`space-y-2 rounded-xl px-3 py-2 text-xs ${
                  connStatus.ok
                    ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                    : 'border border-orange-500/30 bg-orange-500/10 text-orange-400'
                }`}
              >
                <div>{connStatus.message}</div>
                {connStatus.models && connStatus.models.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[10px] text-[var(--text-muted)]">账号可用模型（点选切换）：</span>
                    {connStatus.models.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, model: m }))}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                          config.model === m
                            ? 'border-emerald-500 bg-emerald-500 text-slate-950 font-bold'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/6 px-3 py-2 text-[11px]">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={Boolean(config.sessionOnly)}
                  onChange={(e) => {
                    const next = { ...config, sessionOnly: e.target.checked };
                    setConfig(next);
                    saveAiConfig(next);
                    showToast(
                      e.target.checked
                        ? '已开启「关闭即焚」：API Key 仅存于本次会话内存，关闭 App 自动销毁'
                        : '已切回本机持久存储（仍仅保存在你当前设备，不上传任何云端）',
                    );
                  }}
                  className="accent-emerald-500"
                />
                <span>
                  <strong>仅本次运行记忆（关闭即焚）</strong>
                  <span className="ml-1 text-[var(--text-muted)]">公共电脑推荐勾选</span>
                </span>
              </label>

              {config.apiKey.trim() && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    当前：{maskApiKey(config.apiKey)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearStoredApiKey();
                      setConfig((prev) => ({ ...prev, apiKey: '' }));
                      setConnStatus(null);
                      showToast('已从本机彻底销毁 API Key');
                    }}
                    className="cursor-pointer rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-medium text-rose-400 transition hover:bg-rose-500/20"
                  >
                    销毁本机 Key
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                零云端服务器 · 密钥直连官方接口 · 导出 JSON/加密备份时强制剔除 Key，绝不泄露。
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="subtle" onClick={handleTestConn} disabled={testingConn}>
                  {testingConn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
                  测试连通性
                </Button>
                <Button size="sm" onClick={handleSaveConfig}>
                  保存配置
                </Button>
              </div>
            </div>
          </div>
        )}
      </Card>

      {/* Main Chat Timeline Card */}
      <Card className="flex min-h-[460px] flex-col justify-between p-4 sm:p-5">
        <div className="max-h-[56vh] space-y-4 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 text-emerald-500">
                <Sparkles className="h-7 w-7" />
              </div>
              <h2 className="mt-3 text-base font-bold text-[var(--text-primary)]">
                拍包装、拍电子秤、拍外卖，一句话让我帮你全算好填入
              </h2>
              <p className="mt-1 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
                支持一次从相册多选 1~9 张图并自动标号「图1~图9」。你可以直接说：
                <span className="text-[var(--text-primary)]">
                  “图1、2的面包是我早餐吃两个，午饭是图3、4面饼一个、图5、6面饼一个和图7一袋鸡胸肉丸”
                </span>
              </p>

              {/* Quick Starter Chips */}
              <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRun7PhotoDemo}
                  className="cursor-pointer rounded-full border border-emerald-500/40 bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-600 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  ✨ 免 Key 演示：7 张实拍包装+电子秤（恰巴塔×2 + 双面饼 + 鸡胸肉丸）
                </button>
                {[
                  '我今天还剩多少热量和蛋白质？帮我搭配一顿高饱腹晚餐',
                  '中午吃了火鸡面钠太高，明早如果涨秤怎么快速排水肿？',
                  '根据我目前的体重趋势，帮我评估需不需要调整热量预算？',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSend(prompt)}
                    className="lp-surface-2 cursor-pointer rounded-full px-3 py-1.5 text-xs text-[var(--text-secondary)] transition hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`min-w-0 max-w-full overflow-hidden rounded-2xl px-3 py-2.5 text-sm sm:px-4 sm:py-3 sm:max-w-[92%] xl:max-w-[82%] ${
                    msg.role === 'user'
                      ? 'bg-emerald-500/16 text-[var(--text-primary)] border border-emerald-500/30'
                      : msg.isError
                        ? 'border border-orange-500/35 bg-orange-500/10 text-orange-400'
                        : 'lp-surface-2 w-full sm:w-auto text-[var(--text-primary)]'
                  }`}
                >
                  {/* Numbered Image Badges / Thumbnails */}
                  {msg.images && msg.images.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-2">
                      {msg.images.map((img) => (
                        <div
                          key={img.id}
                          className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-slate-900/50"
                        >
                          {img.dataUrl ? (
                            <img
                              src={img.dataUrl}
                              alt={img.label}
                              className="h-16 w-16 object-cover sm:h-20 sm:w-20"
                            />
                          ) : (
                            <div className="flex h-12 w-14 items-center justify-center text-[11px] font-semibold text-emerald-400">
                              {img.label}
                            </div>
                          )}
                          {img.dataUrl && (
                            <span className="absolute top-1 left-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              {img.label}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Message Text */}
                  {msg.role === 'assistant' && !msg.isError ? (
                    <RichChatText content={msg.text} />
                  ) : (
                    <div className="whitespace-pre-wrap text-xs leading-relaxed sm:text-[13px]">
                      {msg.text}
                    </div>
                  )}

                  {/* Interactive Action Confirmation Card */}
                  {msg.role === 'assistant' && msg.actions && (
                    <ActionConfirmCard
                      messageId={msg.id}
                      initialActions={msg.actions}
                      committed={msg.committed}
                      selectedDate={selectedDate}
                      onCommitted={(id) =>
                        setMessages((prev) =>
                          prev.map((m) => (m.id === id ? { ...m, committed: true } : m)),
                        )
                      }
                    />
                  )}

                  {/* Subtle message meta footer with 1-tap copy for assistant replies */}
                  {msg.role === 'assistant' && !msg.isError && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/60 pt-1.5 text-[10px] text-[var(--text-muted)]">
                      <span className="tabular-nums">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(msg.text)
                            .then(() => showToast('已复制 AI 教练回复'))
                            .catch(() => showToast('当前环境不支持一键复制'));
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[var(--text-muted)] transition hover:bg-slate-500/10 hover:text-[var(--text-primary)]"
                      >
                        <Copy className="h-3 w-3" />
                        复制回复
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start">
              <div className="lp-surface-2 inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                正在调用 {config.model} 识图核算营养成分与克重...
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Bottom Composer Dock */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void attachFiles(e.dataTransfer.files);
          }}
          className="mt-4 border-t border-[var(--border-subtle)] pt-3"
        >
          {/* Hidden Album (multi-select) + Camera inputs */}
          <input
            ref={albumInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              if (e.target.files) void attachFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => {
              if (e.target.files) void attachFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          {/* Staged Multi-Photo Numbered Strip (图1..图9) */}
          {pendingImages.length > 0 && (
            <div className="mb-2.5 flex gap-2 overflow-x-auto pb-1">
              {pendingImages.map((img) => (
                <div
                  key={img.id}
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-emerald-500/40"
                >
                  <img src={img.dataUrl} alt={img.label} className="h-full w-full object-cover" />
                  <span className="absolute bottom-1 left-1 rounded bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    {img.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePendingImage(img.id)}
                    aria-label={`移除 ${img.label}`}
                    className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-slate-950/80 text-white hover:bg-orange-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {pendingImages.length < 9 && (
                <button
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                  className="flex h-16 w-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border-strong)] text-[10px] text-[var(--text-muted)] hover:border-emerald-500/50 hover:text-emerald-500"
                >
                  <ImagePlus className="h-4 w-4" />
                  继续加图
                </button>
              )}
            </div>
          )}

          {/* Contextual 1-Tap Coaching Chips (available anytime in conversation) */}
          <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              {
                label: '📊 点评今日饮食',
                prompt: `结合我今天剩余 ${healthContext.remainingCalories} kcal 预算和还需 ${healthContext.remainingProteinG}g 蛋白，简短点评我今天吃得怎么样，下一餐怎么补最稳？`,
              },
              {
                label: '🍱 推荐高蛋白晚餐',
                prompt: `给我推荐 3 个约 ${Math.max(300, Math.min(600, healthContext.remainingCalories))} kcal、蛋白 ≥30g 的便利店或中餐外卖晚餐搭配。`,
              },
              {
                label: '💧 涨秤水肿排查',
                prompt: `如果我连续两天早起称重涨了 0.5kg，请结合我近期趋势帮我判断更像高钠/熬夜水肿还是脂肪反弹，今天该如何稳妥处理？`,
              },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={sending}
                onClick={() => setInputText(chip.prompt)}
                className="lp-surface-2 shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-emerald-500/45 hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Action Toolbar + Textarea + Send */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="subtle"
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                >
                  <ImagePlus className="h-3.5 w-3.5 text-emerald-500" />
                  相册多选 ({pendingImages.length}/9)
                </Button>
                <Button
                  size="sm"
                  variant="subtle"
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5 text-cyan-500" />
                  拍照
                </Button>
              </div>
              <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                支持拖入多图或直接 Ctrl+V 粘贴截图 · Enter 发送
              </span>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={inputText}
                onPaste={(e) => void handlePaste(e)}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="输入问题或说明图片吃法，如：图1、2是我早餐吃2个，午饭是图3、4面饼和图7一袋鸡胸肉丸..."
                className="lp-surface-2 flex-1 resize-none rounded-2xl px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
              />
              <Button
                size="lg"
                onClick={() => void handleSend()}
                disabled={sending || (!inputText.trim() && pendingImages.length === 0)}
                className="h-12 px-4"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">发送</span>
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
