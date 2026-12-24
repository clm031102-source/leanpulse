import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Loader2,
  Send,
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
  SEVEN_PHOTO_DEMO_REPLY,
  testAiConnection,
  type AiChatMessage,
  type ChatImageAttachment,
} from '@/lib/aiCoachChat';
import {
  calculateDailyTargetPlan,
  computeWeightTrendSeries,
  sumMacros,
  recentChange,
} from '@/lib/nutrition';
import { useLocale } from '@/lib/useLocale';
import { tr } from '@/lib/i18n';
import { formatTime } from '@/lib/date';
import { foodLabel, servingText } from '@/lib/foodNames';
import { trainingLine } from '@/lib/lifts';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { useHealthStore } from '@/store/useHealthStore';
import { answerCoachMessage, useCoachChat } from '@/store/useCoachChat';
import type { MealType } from '@/types/health';
import { Button, Card } from '@/components/ui/Primitives';
import { RichChatText } from '@/components/ai/RichChatText';

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function MealReceipt({ ids }: { ids: string[] }) {
  const locale = useLocale();
  const logs = useHealthStore((s) => s.foodLogs);
  const sessions = useHealthStore((s) => s.fastingSessions);
  const undo = useHealthStore((s) => s.undoFoodBatch);
  const rows = logs.filter((f) => ids.includes(f.id));
  if (!rows.length) {
    return <p className="mt-2 text-xs text-ink-3">{tr(locale, '这餐已撤销或移除', 'Meal removed')}</p>;
  }
  const ended = sessions.find((s) => s.endedByFoodId && ids.includes(s.endedByFoodId));
  const total = sumMacros(rows);
  return (
    <section aria-label={tr(locale, '入账明细', 'Logged foods')} className="mt-3 space-y-2 text-xs tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="inline-flex items-center gap-1 text-leaf-t">
          <Check className="h-4 w-4" /> {tr(locale, '已经记上了', 'Logged')}
        </strong>
        <span className="text-ink-2">{rows[0].date}</span>
      </div>
      <div className="space-y-2 border-y border-line py-2">
        {rows.map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 break-words">
              {f.eatenAt} {MEAL_LABEL[f.mealType][locale]} · {foodLabel(f, locale, true)}
              <span className="ml-1.5 text-ink-2">{servingText(f, locale)}</span>
            </span>
            <span className="shrink-0">{f.calories} kcal</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{total.calories} kcal · {tr(locale, '蛋白质', 'Protein')} {total.protein} g</strong>
        <Button size="sm" variant="subtle" onClick={() => undo(rows.map((f) => f.id))}>
          {tr(locale, '撤销这餐', 'Undo meal')}
        </Button>
      </div>
      {ended?.endAt && (
        <p className="text-leaf-t">{tr(locale, '断食结束于', 'Fast ended at')} {formatTime(ended.endAt)}</p>
      )}
    </section>
  );
}

function ActionConfirmCard({
  messageId,
  initialActions,
  committed,
  selectedDate,
  eatenAt,
  onCommitted,
}: {
  messageId: string;
  initialActions: AiScreenshotExtraction;
  committed?: boolean;
  selectedDate: string;
  eatenAt?: string;
  onCommitted: (msgId: string, selected: AiScreenshotExtraction | null, ids?: string[]) => void;
}) {
  const locale = useLocale();
  const commit = useHealthStore((s) => s.commitQuickLog);
  const addFoodBatch = useHealthStore((s) => s.addFoodBatch);
  const customFoods = useHealthStore((s) => s.customFoods);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);
  const updateCustomFood = useHealthStore((s) => s.updateCustomFood);

  const [draft, setDraft] = useState<AiScreenshotExtraction>(initialActions);
  const [checkedFoodIdx, setCheckedFoodIdx] = useState<number[]>(() =>
    initialActions.foods.map((_, i) => i),
  );
  const [saveToCatalog, setSaveToCatalog] = useState(true);
  const [includeWeight, setIncludeWeight] = useState(Boolean(initialActions.weight));
  const [includeMeasurements, setIncludeMeasurements] = useState(Boolean(initialActions.measurements));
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
    (includeMeasurements && draft.measurements ? 1 : 0);

  const totalKcal = checkedFoodIdx.reduce((s, idx) => s + (draft.foods[idx]?.calories ?? 0), 0);
  const totalProtein = checkedFoodIdx.reduce((s, idx) => s + (draft.foods[idx]?.protein ?? 0), 0);

  const handleCommit = () => {
    if (committed || totalSelected === 0) return;
    const picked = checkedFoodIdx.map((i) => draft.foods[i]).filter(Boolean);
    if (saveToCatalog) {
      for (const f of picked) {
        if (f.grams <= 0) continue;
        const per100 = (v: number) => Number(((v * 100) / f.grams).toFixed(1));
        const food = {
          name: f.name,
          category: 'custom' as const,
          caloriesPer100g: Math.round(per100(f.calories)),
          proteinPer100g: per100(f.protein),
          carbsPer100g: per100(f.carbs),
          fatPer100g: per100(f.fat),
          fiberPer100g: per100(f.fiber),
          defaultServingName: f.servingLabel,
          defaultServingGrams: f.grams,
          tags: [],
        };
        // The same packet photographed twice should not end up in the list twice
        const known = customFoods.find((c) => c.name === f.name);
        if (known) updateCustomFood(known.id, food);
        else addCustomFood(food);
      }
    }
    const foods = picked.map((f) => ({ ...f, date: selectedDate, eatenAt }));
    if (foods.length === totalSelected) {
      onCommitted(messageId, null, addFoodBatch(foods));
      return;
    }
    // Keep a single v3 undo for cards that also include health metrics.
    commit({
      foods,
      weight:
        includeWeight && draft.weight
          ? [{ date: selectedDate, weightKg: draft.weight.weightKg, bodyFatPct: draft.weight.bodyFatPct, mood: draft.weight.mood ?? 'calm', note: draft.weight.note }]
          : [],
      measurement: includeMeasurements && draft.measurements ? [{ date: selectedDate, ...draft.measurements }] : [],
      steps: includeSteps && draft.steps ? [{ date: selectedDate, steps: draft.steps }] : [],
      exercises: includeEx
        ? draft.exercises.map((ex) => ({ date: selectedDate, name: ex.name, category: ex.category, durationMin: ex.durationMin, met: 5, caloriesBurned: ex.caloriesBurned }))
        : [],
      waterMl: includeWater && draft.waterMl ? [{ date: selectedDate, ml: draft.waterMl }] : [],
      sleep:
        includeSleep && draft.sleep
          ? [{ date: selectedDate, hours: draft.sleep.hours, quality: draft.sleep.quality, highSodium: draft.sleep.highSodium }]
          : [],
    });
    onCommitted(messageId, {
      ...draft, foods: picked,
      weight: includeWeight ? draft.weight : null,
      measurements: includeMeasurements ? draft.measurements : null,
      steps: includeSteps ? draft.steps : null,
      exercises: includeEx ? draft.exercises : [],
      waterMl: includeWater ? draft.waterMl : null,
      sleep: includeSleep ? draft.sleep : null,
    });
  };

  return (
    <div className="mt-4 min-w-0 max-w-full text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-ink">{committed ? tr(locale, '已经记上了', 'Logged') : tr(locale, `要记的 ${totalSelected} 样`, `${totalSelected} to log`)} · {selectedDate} {draft.foods.length > 0 && eatenAt}</span>
        {totalKcal > 0 && (
          <span className="text-ink-2">{tr(locale, `${totalKcal.toLocaleString()} 千卡，蛋白质 ${totalProtein.toFixed(0)} 克`, `${totalKcal.toLocaleString()} kcal, ${totalProtein.toFixed(0)} g protein`)}</span>
        )}
      </div>

      {/* Foods editable list */}
      {!committed && draft.needsFoodReview && draft.foods.length > 0 && (
        <p className="mt-2 text-xs text-brine-t">{tr(locale, '食物明细或份量不确定，请核对后再记。', 'Not sure about the foods or amounts. Check them before logging.')}</p>
      )}
      {draft.foods.length > 0 && (
        <div className="mt-2 divide-y divide-line border-y border-line">
          {draft.foods.map((f, idx) => {
            const checked = checkedFoodIdx.includes(idx);
            return (
              <div
                key={idx}
                className="flex min-w-0 flex-col gap-2 py-2.5 xl:flex-row xl:items-center xl:justify-between"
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
                    className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-md border-[1.5px] ${
                      checked
                        ? 'border-yolk bg-yolk text-on-yolk'
                        : 'border-line-2'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <span className="truncate font-medium text-ink">{f.name}</span>
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums sm:justify-end">
                  <select
                    disabled={committed}
                    value={f.mealType}
                    onChange={(e) => updateFoodMeal(idx, e.target.value as MealType)}
                    aria-label={tr(locale, `${f.name} 记到哪一餐`, `Meal for ${f.name}`)}
                    className="rounded-lg bg-ink/8 px-2 py-1 text-sm text-ink outline-none"
                  >
                    {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => (
                      <option key={m} value={m}>{MEAL_LABEL[m][locale]}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-1 rounded-lg bg-ink/8 px-2 py-1">
                    <input
                      type="number"
                      disabled={committed}
                      value={f.grams}
                      onChange={(e) => updateFoodGrams(idx, Number(e.target.value) || f.grams)}
                      aria-label={tr(locale, `${f.name} 克重`, `Grams of ${f.name}`)}
                      className="no-spinner w-12 bg-transparent text-right text-sm font-semibold text-ink outline-none"
                    />
                    <span className="text-xs text-ink-3">{tr(locale, '克', 'g')}</span>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
                    <span className="text-ink-2">{tr(locale, `蛋白质 ${f.protein}`, `${f.protein} g protein`)}</span>
                    <span className="w-12 text-right font-semibold text-ink">{f.calories}</span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Other health metrics */}
      {(draft.weight || draft.measurements || draft.steps || draft.exercises.length > 0 || draft.waterMl || draft.sleep) && (
        <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {draft.measurements && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input type="checkbox" disabled={committed} checked={includeMeasurements}
                onChange={(e) => setIncludeMeasurements(e.target.checked)} />
              <span>{([
                [tr(locale, '腰围', 'Waist'), draft.measurements.waistCm],
                [tr(locale, '臀围', 'Hips'), draft.measurements.hipCm],
                [tr(locale, '胸围', 'Chest'), draft.measurements.chestCm],
                [tr(locale, '大腿围', 'Thigh'), draft.measurements.thighCm],
              ] as const).filter(([, cm]) => cm !== undefined).map(([label, cm]) => `${label} ${cm} cm`).join(' / ')}</span>
            </label>
          )}
          {draft.weight && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeWeight}
                onChange={(e) => setIncludeWeight(e.target.checked)}
                className=""
              />
              <span>
                {tr(locale, '体重', 'Weight')} <strong>{draft.weight.weightKg} kg</strong>
                {draft.weight.bodyFatPct ? tr(locale, `，体脂 ${draft.weight.bodyFatPct}%`, `, ${draft.weight.bodyFatPct}% fat`) : ''}
              </span>
            </label>
          )}
          {draft.steps && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeSteps}
                onChange={(e) => setIncludeSteps(e.target.checked)}
                className=""
              />
              <span>
                {tr(locale, '步数', 'Steps')} <strong>{draft.steps.toLocaleString()}</strong>
              </span>
            </label>
          )}
          {draft.exercises.length > 0 && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeEx}
                onChange={(e) => setIncludeEx(e.target.checked)}
                className=""
              />
              <span>
                {draft.exercises.map((e) => `${e.name} (${e.caloriesBurned}kcal)`).join(' / ')}
              </span>
            </label>
          )}
          {draft.waterMl && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeWater}
                onChange={(e) => setIncludeWater(e.target.checked)}
                className=""
              />
              <span>{tr(locale, '饮水', 'Water')} +{draft.waterMl} ml</span>
            </label>
          )}
          {draft.sleep && (
            <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="checkbox"
                disabled={committed}
                checked={includeSleep}
                onChange={(e) => setIncludeSleep(e.target.checked)}
                className=""
              />
              <span>{tr(locale, `睡眠 ${draft.sleep.hours} 小时`, `Sleep ${draft.sleep.hours} h`)}</span>
            </label>
          )}
        </div>
      )}

      {!committed && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          {draft.foods.length > 0 ? (
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
              <input
                type="checkbox"
                checked={saveToCatalog}
                onChange={(e) => setSaveToCatalog(e.target.checked)}
                className=""
              />
              {tr(locale, '存下来，下次不用再拍', 'Keep these, so no photo next time')}
            </label>
          ) : (
            <span />
          )}
          <Button disabled={totalSelected === 0} onClick={handleCommit}>
            {tr(locale, '记上', 'Log')}
          </Button>
        </div>
      )}
    </div>
  );
}

export function AiAssistantView() {
  const locale = useLocale();
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const profile = useHealthStore((s) => s.profile);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const dailySteps = useHealthStore((s) => s.dailySteps);
  const showToast = useHealthStore((s) => s.showToast);
  const photo = (n: number) => tr(locale, `图${n}`, `Photo ${n}`);

  const [config, setConfig] = useState<AiVisionConfig>(() => loadAiConfig());
  const [showConfig, setShowConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<{
    ok: boolean;
    message: string;
    models?: string[];
  } | null>(null);

  const { messages, sending, setMessages } = useCoachChat();
  const [inputText, setInputText] = useState('');
  const [pendingImages, setPendingImages] = useState<ChatImageAttachment[]>([]);
  const inputRevision = useRef(0);

  const albumInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Follow new messages inside the chat only. scrollIntoView also moved the whole page,
  // so opening this tab used to hide its own header.
  const seenMessage = useRef<string | undefined>(undefined);
  useEffect(() => {
    const latest = messages.at(-1)?.id;
    if (latest === seenMessage.current) return;
    seenMessage.current = latest;
    const box = bottomRef.current?.parentElement;
    box?.scrollTo?.({ top: box.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // A question handed over from the log sheet
  const aiDraft = useHealthStore((s) => s.aiDraft);
  const setAiDraft = useHealthStore((s) => s.setAiDraft);
  useEffect(() => {
    if (!aiDraft) return;
    setInputText(aiDraft);
    setAiDraft(null);
  }, [aiDraft, setAiDraft]);

  // Live user health context injected into every AI conversation
  const healthContext = useMemo(() => {
    const series = computeWeightTrendSeries(weightLogs);
    const currentWeightKg = series[series.length - 1]?.trendKg ?? profile.startWeightKg;
    const weeklyTrendDeltaKg = recentChange(series, selectedDate, 7)?.deltaKg ?? null;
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
      weeklyGoalKg: profile.weeklyRateKg,
      training: trainingLine(exerciseLogs, weightLogs, selectedDate),
    };
  }, [selectedDate, profile, foodLogs, weightLogs, waterLogs, exerciseLogs, dailySteps]);

  const attachFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 9 - pendingImages.length);
    const batch = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      showToast(tr(locale, '一次最多 9 张，已取前 9 张', 'Up to 9 at a time. Took the first 9'));
    }

    const compressed: ChatImageAttachment[] = [];
    for (let i = 0; i < batch.length; i++) {
      try {
        const dataUrl = await compressImageToDataUrl(batch[i], 1280, 0.82);
        compressed.push({
          id: uid('img'),
          dataUrl,
          label: photo(pendingImages.length + i + 1),
        });
      } catch {
        // skip unreadable file
      }
    }

    setPendingImages((prev) =>
      [...prev, ...compressed].map((img, idx) => ({ ...img, label: photo(idx + 1) })),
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
      prev.filter((i) => i.id !== id).map((img, idx) => ({ ...img, label: photo(idx + 1) })),
    );
  };

  const handleSaveConfig = () => {
    saveAiConfig(config);
    setShowConfig(false);
    showToast(tr(locale, '已保存，Key 只存在这台设备', 'Saved. The key stays on this device'));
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
    if (useCoachChat.getState().sending) return;

    const currentImgs = [...pendingImages];
    const userMsg: AiChatMessage = {
      id: uid('msg-u'),
      role: 'user',
      text,
      images: currentImgs.length > 0 ? currentImgs : undefined,
      timestamp: Date.now(),
    };

    const sentRevision = inputRevision.current;
    setInputText('');
    setPendingImages([]);
    await answerCoachMessage(userMsg, config, healthContext, overrideText !== undefined);
    const last = useCoachChat.getState().messages.at(-1);
    if (last?.isError) {
      if (sentRevision === inputRevision.current) {
        setInputText((draft) => draft || text);
        setPendingImages((files) => files.length ? files : currentImgs);
      }
      if (last.text.includes('API Key')) setShowConfig(true);
    }
  };

  const handleRun7PhotoDemo = () => {
    const en = locale === 'en' ? SEVEN_PHOTO_DEMO_REPLY.en : null;
    const uMsg: AiChatMessage = {
      id: uid('demo-u'),
      role: 'user',
      text: (en ?? SEVEN_PHOTO_DEMO_REPLY).userPrompt,
      images: Array.from({ length: 7 }, (_, i) => ({
        id: `demo-img-${i + 1}`,
        dataUrl: '',
        label: photo(i + 1),
      })),
      timestamp: Date.now(),
    };
    const aMsg: AiChatMessage = {
      id: uid('demo-a'),
      role: 'assistant',
      text: (en ?? SEVEN_PHOTO_DEMO_REPLY).displayText,
      actions: en
        ? { ...SEVEN_PHOTO_DEMO_REPLY.actions, foods: SEVEN_PHOTO_DEMO_REPLY.actions.foods.map((f, i) => ({ ...f, name: en.names[i][0], servingLabel: en.names[i][1] })) }
        : SEVEN_PHOTO_DEMO_REPLY.actions,
      recordDate: selectedDate,
      timestamp: Date.now() + 1,
    };
    setMessages((prev) => [...prev, uMsg, aMsg]);
  };

  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === config.providerId) ?? AI_PROVIDER_PRESETS[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[34px] leading-tight text-ink sm:text-[40px]">{tr(locale, '拍下来，我来算', 'Snap it, I will count')}</h1>
          <p className="mt-1.5 max-w-[60ch] text-sm leading-relaxed text-ink-2">
            {tr(
              locale,
              `说清吃了什么，常见食物直接记。只发照片会先请你核对，一次最多 9 张。${healthContext.remainingCalories >= 0 ? `当天还剩 ${healthContext.remainingCalories.toLocaleString()} 千卡` : `当天超出 ${Math.abs(healthContext.remainingCalories).toLocaleString()} 千卡`}，蛋白质${healthContext.remainingProteinG > 0 ? `还差 ${healthContext.remainingProteinG} 克` : '已经吃够'}。`,
              `Tell me what you ate to log common foods directly. Photos alone need review, up to 9 at a time. ${healthContext.remainingCalories.toLocaleString()} kcal left for this day.`,
            )}
          </p>
        </div>
        <div className="flex gap-1">
          {messages.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setMessages([])}>
              {tr(locale, '清空对话', 'Clear')}
            </Button>
          )}
          <Button size="sm" variant={config.apiKey.trim() ? 'ghost' : 'subtle'} onClick={() => setShowConfig((v) => !v)} aria-expanded={showConfig}>
            {showConfig ? tr(locale, '收起设置', 'Close') : config.apiKey.trim() ? tr(locale, '接口设置', 'Settings') : tr(locale, '填 API Key', 'Add API key')}
          </Button>
        </div>
      </div>

      {showConfig && (
      <Card>
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="max-w-[62ch] text-ink-2">
                {tr(
                  locale,
                  '识图用的是你自己的 AI 账号。选一家，把它给你的 Key 粘进来就能用，费用由那家按用量收。',
                  'Photos are read with your own AI account. Pick a provider and paste its key; it bills you by use.',
                )}
              </span>
              {activePreset.docUrl && (
                <a
                  href={activePreset.docUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-water-t hover:underline"
                >
                  {tr(locale, '去拿 Key', 'Get a key')} <ExternalLink className="h-3 w-3" />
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
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                    config.providerId === p.id
                      ? 'border-yolk bg-yolk/18 text-yolk-t'
                      : 'border-line bg-panel text-ink-2'
                  }`}
                >
                  {tr(locale, p.nameZh, p.nameEn)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-ink-2">API Key</label>
                <input
                  type="password"
                  value={config.apiKey}
                  onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                  placeholder={activePreset.keyPlaceholder}
                  className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-2">{tr(locale, '模型', 'Model')}</label>
                <input
                  value={config.model}
                  onChange={(e) => setConfig((prev) => ({ ...prev, model: e.target.value }))}
                  className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-ink-2">{tr(locale, '接口地址', 'Endpoint')}</label>
                <input
                  value={config.baseUrl}
                  onChange={(e) => setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            {connStatus && (
              <div
                className={`space-y-2 rounded-xl px-3 py-2 text-xs ${
                  connStatus.ok
                    ? 'border border-yolk/30 bg-yolk/13 text-yolk-t'
                    : 'border border-chili/30 bg-chili/13 text-chili-t'
                }`}
              >
                <div>{connStatus.message}</div>
                {connStatus.models && connStatus.models.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-xs text-ink-3">{tr(locale, '你的账号能用这些，点一下切换：', 'Your account can use these. Tap to switch:')}</span>
                    {connStatus.models.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setConfig((prev) => ({ ...prev, model: m }))}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono text-xs ${
                          config.model === m
                            ? 'border-yolk bg-yolk text-on-yolk font-bold'
                            : 'border-line bg-panel text-ink'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <label className="inline-flex cursor-pointer items-center gap-2 text-ink">
                <input
                  type="checkbox"
                  checked={Boolean(config.sessionOnly)}
                  onChange={(e) => {
                    const next = { ...config, sessionOnly: e.target.checked };
                    setConfig(next);
                    saveAiConfig(next);
                    showToast(
                      e.target.checked
                        ? tr(locale, '关掉应用后 Key 会被清除', 'The key is forgotten when the app closes')
                        : tr(locale, 'Key 会存在这台设备上，不会上传', 'The key stays on this device and is never uploaded'),
                    );
                  }}
                  className=""
                />
                <span>
                  {tr(locale, '关掉就忘记 Key', 'Forget the key on close')}
                  <span className="ml-1.5 text-ink-3">{tr(locale, '在别人的电脑上用时勾选', 'for a computer that is not yours')}</span>
                </span>
              </label>

              {config.apiKey.trim() && (
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-ink-3">
                    {tr(locale, '当前：', 'Now: ')}{maskApiKey(config.apiKey)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearStoredApiKey();
                      setConfig((prev) => ({ ...prev, apiKey: '' }));
                      setConnStatus(null);
                      showToast(tr(locale, 'Key 已从这台设备删除', 'Key removed from this device'));
                    }}
                    className="cursor-pointer rounded-md border border-chili/30 bg-chili/13 px-2 py-0.5 text-xs font-medium text-chili-t transition hover:bg-chili/23"
                  >
                    {tr(locale, '删除 Key', 'Remove key')}
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-ink-3">
                {tr(locale, 'Key 只存在这台设备，直接发给你选的那家，备份和同步都不会带上它。', 'The key stays here and goes straight to the provider you chose. Backups and sync leave it out.')}
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="subtle" onClick={handleTestConn} disabled={testingConn}>
                  {testingConn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wifi className="h-3.5 w-3.5" />}
                  {tr(locale, '测试一下', 'Test')}
                </Button>
                <Button size="sm" onClick={handleSaveConfig}>
                  {tr(locale, '保存', 'Save')}
                </Button>
              </div>
            </div>
          </div>
      </Card>
      )}

      {/* Main Chat Timeline Card */}
      <Card className="flex min-h-[460px] flex-col justify-between p-4 sm:p-5">
        <div className="max-h-[56vh] space-y-4 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="max-w-md text-sm leading-relaxed text-ink-2">
                {tr(locale, '试试说', 'Try saying ')}
                <span className="text-ink">{tr(locale, '“我刚吃了两个鸡蛋，喝了 250ml 牛奶”', '“110g egg, 250ml milk”')}</span>
                {tr(locale, '，记错可整餐撤销。', '. You can undo the entire meal.')}
              </p>

              {/* Quick Starter Chips */}
              <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRun7PhotoDemo}
                  className="cursor-pointer rounded-full border border-yolk/40 bg-yolk/15 px-3.5 py-2 text-xs font-semibold text-yolk-t transition hover:bg-yolk/23"
                >
                  {tr(locale, '先看个演示，不用 Key', 'See a demo, no key needed')}
                </button>
                {[
                  tr(locale, '今天剩下的量，晚饭吃什么能吃饱？', 'What dinner fills me up on what is left today?'),
                  tr(locale, '中午吃了火鸡面，明早体重涨了怎么办？', 'Spicy noodles for lunch. What if I weigh more tomorrow?'),
                  tr(locale, '看看我的体重趋势，要不要改每天的量？', 'Does my weight trend mean I should change my target?'),
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void handleSend(prompt)}
                    className="lp-surface-2 cursor-pointer rounded-full px-3 py-1.5 text-xs text-ink-2 transition hover:border-yolk/40 hover:text-ink"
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
                      ? 'bg-yolk/19 text-ink border border-yolk/30'
                      : msg.isError
                        ? 'border border-chili/35 bg-chili/13 text-chili-t'
                        : 'lp-surface-2 w-full sm:w-auto text-ink'
                  }`}
                >
                  {/* Numbered Image Badges / Thumbnails */}
                  {msg.images && msg.images.length > 0 && (
                    <div className="mb-2.5 flex flex-wrap gap-2">
                      {msg.images.map((img) => (
                        <div
                          key={img.id}
                          className="relative overflow-hidden rounded-xl border border-line bg-[#170b16]/65"
                        >
                          {img.dataUrl ? (
                            <img
                              src={img.dataUrl}
                              alt={img.label}
                              className="h-16 w-16 object-cover sm:h-20 sm:w-20"
                            />
                          ) : (
                            <div className="flex h-12 w-14 items-center justify-center text-xs font-semibold text-yolk-t">
                              {img.label}
                            </div>
                          )}
                          {img.dataUrl && (
                            <span className="absolute top-1 left-1 rounded bg-[#170b16]/65 px-1.5 py-0.5 text-xs font-bold text-yolk-t">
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

                  {msg.mealIds?.length ? <MealReceipt ids={msg.mealIds} /> : null}

                  {/* Interactive Action Confirmation Card */}
                  {msg.role === 'assistant' && msg.actions && (
                    <ActionConfirmCard
                      key={msg.committed ? 'saved' : 'draft'}
                      messageId={msg.id}
                      initialActions={msg.actions}
                      committed={msg.committed}
                      selectedDate={msg.recordDate ?? selectedDate}
                      eatenAt={msg.eatenAt}
                      onCommitted={(id, actions, ids) =>
                        setMessages((prev) =>
                          prev.map((m) => m.id === id ? {
                            ...m, committed: true, mealIds: ids ?? m.mealIds, actions,
                          } : m),
                        )
                      }
                    />
                  )}

                  {/* Subtle message meta footer with 1-tap copy for assistant replies */}
                  {msg.role === 'assistant' && !msg.isError && (
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-line/60 pt-1.5 text-xs text-ink-3">
                      <span className="tabular-nums">
                        {formatTime(msg.timestamp)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(msg.text)
                            .then(() => showToast(tr(locale, '已复制', 'Copied')))
                            .catch(() => showToast(tr(locale, '当前环境不支持一键复制', 'Copying is blocked here')));
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-ink-3 transition hover:bg-ink/10 hover:text-ink"
                      >
                        <Copy className="h-3 w-3" />
                        {tr(locale, '复制', 'Copy')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start">
              <div className="lp-surface-2 inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs text-ink-2">
                <Loader2 className="h-4 w-4 animate-spin text-yolk-t" />
                {tr(locale, '正在处理', 'Working…')}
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
          className="mt-4 border-t border-line pt-3"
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
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-yolk/40"
                >
                  <img src={img.dataUrl} alt={img.label} className="h-full w-full object-cover" />
                  <span className="absolute bottom-1 left-1 rounded bg-[#170b16]/65 px-1.5 py-0.5 text-xs font-bold text-yolk-t">
                    {img.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => removePendingImage(img.id)}
                    aria-label={tr(locale, `移除 ${img.label}`, `Remove ${img.label}`)}
                    className="absolute top-1 right-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#170b16]/65 text-canvas hover:bg-chili"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {pendingImages.length < 9 && (
                <button
                  type="button"
                  onClick={() => albumInputRef.current?.click()}
                  className="flex h-16 w-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-2 text-xs text-ink-3 hover:border-yolk/50 hover:text-yolk-t"
                >
                  <ImagePlus className="h-4 w-4" />
                  {tr(locale, '继续加图', 'Add more')}
                </button>
              )}
            </div>
          )}

          {/* Contextual 1-Tap Coaching Chips (available anytime in conversation) */}
          <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {[
              {
                label: tr(locale, '今天吃得怎么样', 'How did I eat today'),
                prompt: tr(
                  locale,
                  `结合我今天剩余 ${healthContext.remainingCalories} kcal 预算和还需 ${healthContext.remainingProteinG}g 蛋白，简短点评我今天吃得怎么样，下一餐怎么补最稳？`,
                  `I have ${healthContext.remainingCalories} kcal and ${healthContext.remainingProteinG} g of protein left today. Briefly, how did I eat, and what should the next meal be?`,
                ),
              },
              {
                label: tr(locale, '晚饭吃什么', 'Dinner ideas'),
                prompt: tr(
                  locale,
                  `给我推荐 3 个约 ${Math.max(300, Math.min(600, healthContext.remainingCalories))} kcal、蛋白 ≥30g 的便利店或中餐外卖晚餐搭配。`,
                  `Suggest 3 takeout or grocery-store dinners of about ${Math.max(300, Math.min(600, healthContext.remainingCalories))} kcal with at least 30 g of protein.`,
                ),
              },
              {
                label: tr(locale, '体重怎么涨了', 'Why am I heavier'),
                prompt: tr(
                  locale,
                  '如果我连续两天早起称重涨了 0.5kg，请结合我近期趋势帮我判断更像高钠/熬夜水肿还是脂肪反弹，今天该如何稳妥处理？',
                  'The scale is up 0.5 kg two mornings in a row. Going by my recent trend, is it salt and poor sleep or fat, and what should I do today?',
                ),
              },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={sending}
                onClick={() => setInputText(chip.prompt)}
                className="lp-surface-2 shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium text-ink-2 transition hover:border-yolk/45 hover:text-ink disabled:opacity-50"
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
                  <ImagePlus className="h-3.5 w-3.5 text-ink-3" />
                  {tr(locale, '相册', 'Photos')}{pendingImages.length > 0 ? ` ${pendingImages.length}/9` : ''}
                </Button>
                <Button
                  size="sm"
                  variant="subtle"
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5 text-ink-3" />
                  {tr(locale, '拍照', 'Camera')}
                </Button>
              </div>
              <span className="hidden text-xs text-ink-3 sm:inline">
                {tr(locale, '可以拖图进来，或直接粘贴截图', 'Drop images here, or paste a screenshot')}
              </span>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={inputText}
                onPaste={(e) => void handlePaste(e)}
                onChange={(e) => { inputRevision.current++; setInputText(e.target.value); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                aria-label={tr(locale, '报餐或提问', 'Log a meal or ask')}
                placeholder={tr(locale, '吃了什么，或者想问什么', 'What did you eat, or what do you want to know')}
                className="lp-surface-2 flex-1 resize-none rounded-2xl px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-3 focus:border-yolk outline-none"
              />
              <Button
                size="lg"
                onClick={() => void handleSend()}
                aria-label={tr(locale, '发送', 'Send')}
                disabled={sending || (!inputText.trim() && pendingImages.length === 0)}
                className="h-12 px-4"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">{tr(locale, '发送', 'Send')}</span>
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
