import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Droplets,
  ExternalLink,
  Footprints,
  ImagePlus,
  KeyRound,
  Loader2,
  Moon,
  Scale,
  Settings2,
  ShieldCheck,
  Sparkles,
  Utensils,
} from 'lucide-react';
import {
  AI_PROVIDER_PRESETS,
  analyzeScreenshotWithAi,
  compressImageToDataUrl,
  DEMO_AI_EXTRACTIONS,
  loadAiConfig,
  saveAiConfig,
  type AiScreenshotExtraction,
  type AiVisionConfig,
} from '@/lib/aiScreenshotImport';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Badge, Button, Modal } from '@/components/ui/Primitives';

export function AiScreenshotModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const addWeightLog = useHealthStore((s) => s.addWeightLog);
  const addBodyMeasurement = useHealthStore((s) => s.addBodyMeasurement);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const addWater = useHealthStore((s) => s.addWater);
  const upsertSleepLog = useHealthStore((s) => s.upsertSleepLog);
  const showToast = useHealthStore((s) => s.showToast);

  const [config, setConfig] = useState<AiVisionConfig>(() => loadAiConfig());
  const [configOpen, setConfigOpen] = useState(() => !loadAiConfig().apiKey);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [userHint, setUserHint] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<AiScreenshotExtraction | null>(null);

  // Selection toggles for extracted sections
  const [selectedFoodIdx, setSelectedFoodIdx] = useState<number[]>([]);
  const [includeWeight, setIncludeWeight] = useState(true);
  const [includeSteps, setIncludeSteps] = useState(true);
  const [includeExercises, setIncludeExercises] = useState(true);
  const [includeWater, setIncludeWater] = useState(true);
  const [includeSleep, setIncludeSleep] = useState(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Support direct Ctrl+V / Cmd+V pasting screenshots right into the modal!
  useEffect(() => {
    if (!open) return;
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            await handleFileSelected(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open]);

  const applyExtractionToState = (res: AiScreenshotExtraction) => {
    setExtraction(res);
    setSelectedFoodIdx(res.foods.map((_, i) => i));
    setIncludeWeight(Boolean(res.weight));
    setIncludeSteps(Boolean(res.steps));
    setIncludeExercises(res.exercises.length > 0);
    setIncludeWater(Boolean(res.waterMl));
    setIncludeSleep(Boolean(res.sleep));
  };

  const handleFileSelected = async (file: Blob) => {
    setErrorMsg(null);
    setExtraction(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImagePreview(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '读取图片失败');
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await handleFileSelected(file);
    }
  };

  const handleSaveConfig = () => {
    saveAiConfig(config);
    setConfigOpen(false);
    showToast(`已保存 ${config.model} 识图接口配置（密钥仅存本机）`);
  };

  const handleAnalyze = async () => {
    if (!imagePreview) return;
    saveAiConfig(config);
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await analyzeScreenshotWithAi({
        config,
        imageDataUrl: imagePreview,
        userHint,
      });
      applyExtractionToState(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '识别失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  const countSelectedItems = (): number => {
    if (!extraction) return 0;
    let total = selectedFoodIdx.length;
    if (includeWeight && extraction.weight) total += 1;
    if (includeSteps && extraction.steps) total += 1;
    if (includeExercises) total += extraction.exercises.length;
    if (includeWater && extraction.waterMl) total += 1;
    if (includeSleep && extraction.sleep) total += 1;
    if (extraction.measurements) total += 1;
    return total;
  };

  const handleCommitAll = () => {
    if (!extraction) return;
    let written = 0;

    selectedFoodIdx.forEach((idx) => {
      const f = extraction.foods[idx];
      if (!f) return;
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
      written++;
    });

    if (includeWeight && extraction.weight) {
      addWeightLog({
        date: selectedDate,
        weightKg: extraction.weight.weightKg,
        bodyFatPct: extraction.weight.bodyFatPct,
        mood: extraction.weight.mood ?? 'calm',
        note: extraction.weight.note,
      });
      written++;
    }

    if (extraction.measurements) {
      addBodyMeasurement({
        date: selectedDate,
        ...extraction.measurements,
      });
      written++;
    }

    if (includeSteps && extraction.steps) {
      setStepsForDate(selectedDate, extraction.steps);
      written++;
    }

    if (includeExercises) {
      for (const ex of extraction.exercises) {
        addExerciseLog({
          date: selectedDate,
          name: ex.name,
          category: ex.category,
          durationMin: ex.durationMin,
          met: 5.0,
          caloriesBurned: ex.caloriesBurned,
          notes: 'AI 截图识别',
        });
        written++;
      }
    }

    if (includeWater && extraction.waterMl) {
      addWater(selectedDate, extraction.waterMl);
      written++;
    }

    if (includeSleep && extraction.sleep) {
      upsertSleepLog({
        date: selectedDate,
        hours: extraction.sleep.hours,
        quality: extraction.sleep.quality,
        highSodium: extraction.sleep.highSodium,
      });
      written++;
    }

    showToast(`AI 识图已自动填入 ${written} 项健康数据到 ${selectedDate}！`);
    setExtraction(null);
    setImagePreview(null);
    setUserHint('');
    onClose();
  };

  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === config.providerId) ?? AI_PROVIDER_PRESETS[0];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="AI 截图全自动填表 · DeepSeek Vision"
      subtitle="丢进餐食照、外卖订单、营养成分表、体脂秤或苹果健康截图，一键识别并自动填满系统"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* API Configuration Collapsible Panel */}
        <div className="lp-surface-2 rounded-2xl p-3.5">
          <button
            type="button"
            onClick={() => setConfigOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-500" />
              <span className="font-semibold text-[var(--text-primary)]">
                API 接口配置 · {activePreset.nameZh} ({config.model})
              </span>
              <Badge tone={config.apiKey.trim() ? 'emerald' : 'amber'}>
                {config.apiKey.trim() ? '已配置密钥' : '待填入 Key'}
              </Badge>
            </div>
            <span className="text-[var(--text-muted)]">
              {configOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </button>

          {configOpen && (
            <div className="mt-3 space-y-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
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

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                    API Key（仅保存在本机浏览器）
                  </label>
                  <input
                    type="password"
                    value={config.apiKey}
                    onChange={(e) => setConfig((prev) => ({ ...prev, apiKey: e.target.value }))}
                    placeholder={activePreset.keyPlaceholder}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                    视觉模型 ID
                  </label>
                  <input
                    value={config.model}
                    onChange={(e) => setConfig((prev) => ({ ...prev, model: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                  API Base URL（OpenAI 兼容格式）
                </label>
                <input
                  value={config.baseUrl}
                  onChange={(e) => setConfig((prev) => ({ ...prev, baseUrl: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  {activePreset.noteZh}
                </span>
                <div className="flex items-center gap-2">
                  {activePreset.docUrl && (
                    <a
                      href={activePreset.docUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-500 hover:underline"
                    >
                      获取 Key <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <Button size="sm" onClick={handleSaveConfig}>
                    保存配置
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Drag-Drop / Paste / iPhone Camera Upload Zone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="rounded-2xl border-2 border-dashed border-emerald-500/35 bg-emerald-500/5 p-5 text-center transition hover:border-emerald-500/60"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileSelected(f);
              e.target.value = '';
            }}
            className="hidden"
          />

          {imagePreview ? (
            <div className="space-y-3">
              <div className="flex justify-center">
                <img
                  src={imagePreview}
                  alt="待识别截图预览"
                  className="max-h-56 rounded-xl border border-[var(--border-subtle)] object-contain shadow-lg"
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <input
                  value={userHint}
                  onChange={(e) => setUserHint(e.target.value)}
                  placeholder="可选备注：如“这是晚餐，只吃了一半米饭”"
                  className="lp-surface-2 w-full max-w-sm rounded-xl px-3 py-1.5 text-xs text-[var(--text-primary)]"
                />
                <Button size="sm" variant="subtle" onClick={() => fileInputRef.current?.click()}>
                  换一张图
                </Button>
                <Button size="sm" onClick={handleAnalyze} disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      DeepSeek 识别中...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      开始 AI 识图解析
                    </>
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
                <ImagePlus className="h-6 w-6" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">
                  拖入图片、直接 <kbd className="rounded bg-slate-500/20 px-1.5 py-0.5 text-xs">Ctrl+V</kbd> 粘贴截图，或点下方上传
                </div>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  在 iPhone 上可直接调起「照片图库 / 最近截屏 / 相机拍照」· 图片自动压缩提速省流量
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Camera className="h-3.5 w-3.5" />
                  选择截图 / 拍照
                </Button>
                <Button size="sm" variant="subtle" onClick={() => setConfigOpen(true)}>
                  <Settings2 className="h-3.5 w-3.5" />
                  配置 DeepSeek Key
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Zero-Key Instant Demo Showcase Pills */}
        {!extraction && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-[var(--text-muted)]">暂无 Key 先体验效果：</span>
            {DEMO_AI_EXTRACTIONS.map((demo) => (
              <button
                key={demo.id}
                type="button"
                onClick={() => applyExtractionToState(demo.extraction)}
                className="lp-surface-2 cursor-pointer rounded-full px-2.5 py-1 text-[var(--text-secondary)] transition hover:border-emerald-500/45 hover:text-[var(--text-primary)]"
              >
                {demo.label}
              </button>
            ))}
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div className="rounded-xl border border-orange-500/35 bg-orange-500/10 px-3.5 py-2.5 text-xs text-orange-400">
            {errorMsg}
          </div>
        )}

        {/* Structured Editable Extraction Preview */}
        {extraction && (
          <div className="space-y-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/6 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                <Sparkles className="h-4 w-4" />
                识别完成 · 核对后一键填入 {selectedDate}
              </div>
              <Badge tone="emerald">已选 {countSelectedItems()} 项</Badge>
            </div>
            <p className="text-xs text-[var(--text-primary)]">{extraction.summaryZh}</p>

            {/* Foods */}
            {extraction.foods.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                  <Utensils className="h-3.5 w-3.5 text-emerald-500" />
                  饮食明细（可微调餐次与热量）
                </div>
                {extraction.foods.map((f, idx) => {
                  const checked = selectedFoodIdx.includes(idx);
                  return (
                    <div
                      key={idx}
                      className="flex flex-col gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFoodIdx((prev) =>
                            prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                          )
                        }
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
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
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {f.name}
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                          {f.servingLabel}
                        </span>
                      </button>

                      <div className="flex items-center justify-between gap-2 tabular-nums sm:justify-end">
                        <select
                          value={f.mealType}
                          onChange={(e) => {
                            const nextMeal = e.target.value as MealType;
                            setExtraction((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    foods: prev.foods.map((item, i) =>
                                      i === idx ? { ...item, mealType: nextMeal } : item,
                                    ),
                                  }
                                : prev,
                            );
                          }}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="breakfast">早餐</option>
                          <option value="lunch">午餐</option>
                          <option value="dinner">晚餐</option>
                          <option value="snack">加餐</option>
                        </select>
                        <span className="text-cyan-500">P {f.protein}g</span>
                        <span className="font-bold text-[var(--text-primary)]">{f.calories} kcal</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Multi-metric pills (Weight / Steps / Exercise / Water / Sleep) */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {extraction.weight && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeWeight}
                      onChange={(e) => setIncludeWeight(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <Scale className="h-3.5 w-3.5 text-cyan-500" />
                    <span>
                      体重 <strong className="tabular-nums">{extraction.weight.weightKg} kg</strong>
                      {extraction.weight.bodyFatPct ? ` · 体脂 ${extraction.weight.bodyFatPct}%` : ''}
                    </span>
                  </span>
                </label>
              )}

              {extraction.steps && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeSteps}
                      onChange={(e) => setIncludeSteps(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <Footprints className="h-3.5 w-3.5 text-amber-500" />
                    <span>
                      步数 <strong className="tabular-nums">{extraction.steps.toLocaleString()} 步</strong>
                    </span>
                  </span>
                </label>
              )}

              {extraction.exercises.length > 0 && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeExercises}
                      onChange={(e) => setIncludeExercises(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <Activity className="h-3.5 w-3.5 text-emerald-500" />
                    <span>
                      运动 {extraction.exercises.map((e) => `${e.name} (${e.caloriesBurned}kcal)`).join(' / ')}
                    </span>
                  </span>
                </label>
              )}

              {extraction.waterMl && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeWater}
                      onChange={(e) => setIncludeWater(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <Droplets className="h-3.5 w-3.5 text-cyan-400" />
                    <span>
                      饮水 <strong className="tabular-nums">+{extraction.waterMl} ml</strong>
                    </span>
                  </span>
                </label>
              )}

              {extraction.sleep && (
                <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={includeSleep}
                      onChange={(e) => setIncludeSleep(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <Moon className="h-3.5 w-3.5 text-indigo-400" />
                    <span>
                      睡眠 <strong className="tabular-nums">{extraction.sleep.hours} 小时</strong>
                    </span>
                  </span>
                </label>
              )}
            </div>
          </div>
        )}

        {/* Sealed Sticky Footer */}
        <div className="sticky -bottom-4 z-10 -mx-5 flex justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 shadow-[0_-8px_20px_-10px_rgba(0,0,0,0.45)]">
          <Button variant="ghost" size="sm" onClick={onClose}>
            取消
          </Button>
          <Button
            size="sm"
            disabled={!extraction || countSelectedItems() === 0}
            onClick={handleCommitAll}
          >
            <Sparkles className="h-3.5 w-3.5" />
            一键自动填入系统 ({countSelectedItems()} 项)
          </Button>
        </div>
      </div>
    </Modal>
  );
}
