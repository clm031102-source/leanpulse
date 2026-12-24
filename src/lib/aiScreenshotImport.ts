import { say } from '@/lib/say';
import type { ExerciseCategory, MealType, WeightLogEntry } from '@/types/health';

export interface AiVisionConfig {
  providerId: 'deepseek' | 'siliconflow' | 'zhipu' | 'dashscope' | 'custom';
  baseUrl: string;
  model: string;
  apiKey: string;
  /** When true, apiKey is stored ONLY in sessionStorage (wiped on app close) */
  sessionOnly?: boolean;
}

export interface AiProviderPreset {
  id: AiVisionConfig['providerId'];
  nameZh: string;
  nameEn: string;
  badge: string;
  baseUrl: string;
  model: string;
  keyPlaceholder: string;
  docUrl: string;
  noteZh: string;
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'deepseek',
    nameZh: 'DeepSeek 官方',
    nameEn: 'DeepSeek',
    badge: '默认推荐 · 支持直连',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-flash',
    keyPlaceholder: 'sk-xxxxxxxxxxxxxxxxxxxxxxxx',
    docUrl: 'https://platform.deepseek.com/api_keys',
    noteZh: '官方原生多模态模型 deepseek-flash，浏览器与 iPhone 直连可用（已实测支持 CORS）。',
  },
  {
    id: 'zhipu',
    nameZh: '智谱清言 GLM-4V',
    nameEn: 'Zhipu GLM-4V',
    badge: '提供免费识图额度',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4v-flash',
    keyPlaceholder: 'API Key',
    docUrl: 'https://open.bigmodel.cn/',
    noteZh: '国内访问极快，glm-4v-flash 识图识别中文外卖截图与营养表准确率高。',
  },
  {
    id: 'siliconflow',
    nameZh: '硅基流动 SiliconFlow',
    nameEn: 'SiliconFlow',
    badge: '多模型聚合',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-VL-72B-Instruct',
    keyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    docUrl: 'https://cloud.siliconflow.cn/',
    noteZh: '国内节点直连，支持 Qwen2.5-VL、DeepSeek-VL 等高阶视觉模型。',
  },
  {
    id: 'dashscope',
    nameZh: '阿里云百炼 Qwen-VL',
    nameEn: 'Alibaba Qwen-VL',
    badge: '中文图文极强',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-vl-max',
    keyPlaceholder: 'sk-xxxxxxxxxxxxxxxx',
    docUrl: 'https://bailian.console.aliyun.com/',
    noteZh: '对美团/饿了么/体脂秤中文复杂截图版面理解非常稳定。',
  },
  {
    id: 'custom',
    nameZh: '自定义 OpenAI 兼容接口',
    nameEn: 'Any OpenAI-compatible',
    badge: 'BYOK / 自建中转',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-flash',
    keyPlaceholder: 'API Key',
    docUrl: '',
    noteZh: '兼容任意 OpenAI Chat Completions 视觉格式接口（OpenRouter / OneAPI / 自建代理）。',
  },
];

export const AI_CONFIG_STORAGE_KEY = 'leanpulse-ai-vision-config-v1';
export const AI_SESSION_KEY_STORAGE_KEY = 'leanpulse-ai-session-key-v1';

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return '未配置';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function loadAiConfig(): AiVisionConfig {
  let sessionKey = '';
  try {
    sessionKey = window.sessionStorage.getItem(AI_SESSION_KEY_STORAGE_KEY) || '';
  } catch {
    // ignore storage errors
  }

  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiVisionConfig>;
      const sessionOnly = Boolean(parsed.sessionOnly);
      return {
        providerId: parsed.providerId ?? 'deepseek',
        baseUrl: parsed.baseUrl || AI_PROVIDER_PRESETS[0].baseUrl,
        model: parsed.model || AI_PROVIDER_PRESETS[0].model,
        apiKey: sessionOnly ? sessionKey : parsed.apiKey || sessionKey || '',
        sessionOnly,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    providerId: 'deepseek',
    baseUrl: AI_PROVIDER_PRESETS[0].baseUrl,
    model: AI_PROVIDER_PRESETS[0].model,
    apiKey: sessionKey,
    sessionOnly: false,
  };
}

export function saveAiConfig(cfg: AiVisionConfig): void {
  try {
    const sessionOnly = Boolean(cfg.sessionOnly);
    if (sessionOnly) {
      // Keep API key strictly in ephemeral sessionStorage; scrub from persistent localStorage
      if (cfg.apiKey.trim()) {
        window.sessionStorage.setItem(AI_SESSION_KEY_STORAGE_KEY, cfg.apiKey.trim());
      } else {
        window.sessionStorage.removeItem(AI_SESSION_KEY_STORAGE_KEY);
      }
      window.localStorage.setItem(
        AI_CONFIG_STORAGE_KEY,
        JSON.stringify({
          providerId: cfg.providerId,
          baseUrl: cfg.baseUrl,
          model: cfg.model,
          apiKey: '',
          sessionOnly: true,
        }),
      );
    } else {
      window.sessionStorage.removeItem(AI_SESSION_KEY_STORAGE_KEY);
      window.localStorage.setItem(
        AI_CONFIG_STORAGE_KEY,
        JSON.stringify({
          providerId: cfg.providerId,
          baseUrl: cfg.baseUrl,
          model: cfg.model,
          apiKey: cfg.apiKey.trim(),
          sessionOnly: false,
        }),
      );
    }
  } catch {
    // ignore storage errors
  }
}

export function clearStoredApiKey(): void {
  try {
    window.sessionStorage.removeItem(AI_SESSION_KEY_STORAGE_KEY);
    const current = loadAiConfig();
    window.localStorage.setItem(
      AI_CONFIG_STORAGE_KEY,
      JSON.stringify({
        ...current,
        apiKey: '',
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export interface ExtractedFoodDraft {
  name: string;
  mealType: MealType;
  grams: number;
  servingLabel: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
}

export interface ExtractedWeightDraft {
  weightKg: number;
  bodyFatPct?: number;
  mood?: NonNullable<WeightLogEntry['mood']>;
  note?: string;
}

export interface ExtractedMeasurementDraft {
  waistCm?: number;
  hipCm?: number;
  chestCm?: number;
  thighCm?: number;
}

export interface ExtractedExerciseDraft {
  name: string;
  category: ExerciseCategory;
  durationMin: number;
  caloriesBurned: number;
}

export interface ExtractedSleepDraft {
  hours: number;
  quality: 1 | 2 | 3 | 4 | 5;
  highSodium?: boolean;
}

export interface AiScreenshotExtraction {
  detectedScene:
    | 'meal'
    | 'takeout_order'
    | 'nutrition_label'
    | 'scale_weight'
    | 'fitness_steps'
    | 'sleep'
    | 'mixed';
  summaryZh: string;
  foods: ExtractedFoodDraft[];
  needsFoodReview?: boolean;
  weight: ExtractedWeightDraft | null;
  measurements: ExtractedMeasurementDraft | null;
  steps: number | null;
  exercises: ExtractedExerciseDraft[];
  waterMl: number | null;
  sleep: ExtractedSleepDraft | null;
}

const VALID_MEALS = new Set<MealType>(['breakfast', 'lunch', 'dinner', 'snack']);
const VALID_EX_CATS = new Set<ExerciseCategory>(['cardio', 'strength', 'hiit', 'walking', 'sport']);

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

/**
 * Strips markdown code fences and parses + sanitizes structured JSON returned by DeepSeek / Vision API.
 */
export function parseAiExtractionJson(rawContent: string, defaultMeal: MealType = 'lunch'): AiScreenshotExtraction {
  const cleaned = rawContent
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  let obj: Record<string, unknown>;
  try {
    obj = JSON.parse(jsonSlice) as Record<string, unknown>;
  } catch {
    throw new Error(say('AI 返回的内容读不出来，请重试，或换一张更清楚的图。', 'The reply could not be read. Try again, or use a clearer photo.'));
  }

  const rawFoods = Array.isArray(obj.foods) ? obj.foods : [];
  const foods: ExtractedFoodDraft[] = rawFoods
    .map((item) => {
      const f = (item ?? {}) as Record<string, unknown>;
      const name = typeof f.name === 'string' ? f.name.trim() : '';
      if (!name) return null;
      const mealRaw = String(f.mealType ?? defaultMeal) as MealType;
      const mealType: MealType = VALID_MEALS.has(mealRaw) ? mealRaw : defaultMeal;
      const grams = Math.round(clamp(num(f.grams, 150), 5, 3000));
      let calories = Math.round(clamp(num(f.calories, 0), 0, 5000));
      // Guardrail: if model accidentally returned kJ (> 2600 for single typical food item when macros disagree)
      const protein = Number(clamp(num(f.protein, 0), 0, 300).toFixed(1));
      const carbs = Number(clamp(num(f.carbs, 0), 0, 500).toFixed(1));
      const fat = Number(clamp(num(f.fat, 0), 0, 250).toFixed(1));
      const fiber = Number(clamp(num(f.fiber, 0), 0, 80).toFixed(1));
      const macroKcal = Math.round(protein * 4 + carbs * 4 + fat * 9);
      if (calories === 0 && macroKcal > 0) {
        calories = macroKcal;
      } else if (macroKcal > 50 && calories > macroKcal * 3.5 && calories / 4.184 <= macroKcal * 1.35) {
        // Auto-fix accidental kJ value instead of kcal
        calories = Math.round(calories / 4.184);
      }
      return {
        name,
        mealType,
        grams,
        servingLabel: String(f.servingLabel ?? `${grams}g`).trim() || `${grams}g`,
        calories,
        protein,
        carbs,
        fat,
        fiber,
      };
    })
    .filter((x): x is ExtractedFoodDraft => x !== null);

  let weight: ExtractedWeightDraft | null = null;
  if (obj.weight && typeof obj.weight === 'object') {
    const w = obj.weight as Record<string, unknown>;
    let wKg = num(w.weightKg, 0);
    // If screenshot was in Chinese 斤 (e.g. > 110 and unit says jin or > 260)
    if (String(w.unit ?? '').includes('斤') && wKg > 50) {
      wKg = wKg / 2;
    }
    if (wKg >= 25 && wKg <= 250) {
      const bf = num(w.bodyFatPct, 0);
      weight = {
        weightKg: Number(wKg.toFixed(1)),
        bodyFatPct: bf >= 4 && bf <= 60 ? Number(bf.toFixed(1)) : undefined,
        mood: 'calm',
        note: w.note ? String(w.note) : say('AI 截图自动识别', 'Read from a photo'),
      };
    }
  }

  let measurements: ExtractedMeasurementDraft | null = null;
  if (obj.measurements && typeof obj.measurements === 'object') {
    const m = obj.measurements as Record<string, unknown>;
    const waistCm = num(m.waistCm, 0);
    const hipCm = num(m.hipCm, 0);
    const chestCm = num(m.chestCm, 0);
    const thighCm = num(m.thighCm, 0);
    if (waistCm || hipCm || chestCm || thighCm) {
      measurements = {
        waistCm: waistCm >= 40 && waistCm <= 180 ? Number(waistCm.toFixed(1)) : undefined,
        hipCm: hipCm >= 50 && hipCm <= 180 ? Number(hipCm.toFixed(1)) : undefined,
        chestCm: chestCm >= 50 && chestCm <= 180 ? Number(chestCm.toFixed(1)) : undefined,
        thighCm: thighCm >= 30 && thighCm <= 110 ? Number(thighCm.toFixed(1)) : undefined,
      };
      if (!Object.values(measurements).some((value) => value !== undefined)) measurements = null;
    }
  }

  const rawSteps = num(obj.steps, 0);
  const steps = rawSteps >= 100 && rawSteps <= 100_000 ? Math.round(rawSteps) : null;

  const rawWater = num(obj.waterMl, 0);
  const waterMl = rawWater >= 50 && rawWater <= 6000 ? Math.round(rawWater) : null;

  const rawExercises = Array.isArray(obj.exercises) ? obj.exercises : [];
  const exercises: ExtractedExerciseDraft[] = rawExercises
    .map((ex) => {
      const e = (ex ?? {}) as Record<string, unknown>;
      const name = String(e.name ?? '').trim();
      if (!name) return null;
      const catRaw = String(e.category ?? 'cardio') as ExerciseCategory;
      return {
        name,
        category: VALID_EX_CATS.has(catRaw) ? catRaw : 'cardio',
        durationMin: Math.round(clamp(num(e.durationMin, 30), 1, 360)),
        caloriesBurned: Math.round(clamp(num(e.caloriesBurned, 150), 10, 3000)),
      };
    })
    .filter((x): x is ExtractedExerciseDraft => x !== null);

  let sleep: ExtractedSleepDraft | null = null;
  if (obj.sleep && typeof obj.sleep === 'object') {
    const s = obj.sleep as Record<string, unknown>;
    const hrs = num(s.hours, 0);
    if (hrs >= 1 && hrs <= 16) {
      const q = Math.round(clamp(num(s.quality, 4), 1, 5)) as 1 | 2 | 3 | 4 | 5;
      sleep = {
        hours: Number(hrs.toFixed(1)),
        quality: q,
        highSodium: Boolean(s.highSodium),
      };
    }
  }

  const validScenes = new Set<AiScreenshotExtraction['detectedScene']>([
    'meal',
    'takeout_order',
    'nutrition_label',
    'scale_weight',
    'fitness_steps',
    'sleep',
    'mixed',
  ]);
  const sceneRaw = String(obj.detectedScene ?? 'mixed') as AiScreenshotExtraction['detectedScene'];

  return {
    detectedScene: validScenes.has(sceneRaw) ? sceneRaw : 'mixed',
    summaryZh: String(obj.summaryZh ?? say('识别完成。', 'Done.')).trim(),
    needsFoodReview: obj.needsFoodReview === true || foods.length !== rawFoods.length || rawFoods.some((item) => {
      const grams = num(item?.grams);
      const calories = num(item?.calories);
      return grams < 5 || grams > 3000 || calories <= 0 || calories > 5000 ||
        (item?.mealType != null && !VALID_MEALS.has(item.mealType));
    }),
    foods,
    weight,
    measurements,
    steps,
    exercises,
    waterMl,
    sleep,
  };
}

/**
 * Compresses any uploaded or pasted image client-side to <= 1280px JPEG Data URL
 * for ultra-fast iPhone/mobile uploads and minimal API token cost.
 */
export async function compressImageToDataUrl(file: Blob, maxSide = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(say('读取图片失败', 'The image could not be read')));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error(say('图片格式暂不支持，请使用 PNG / JPG / WebP', 'Use a PNG, JPG or WebP image')));
      img.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const SYSTEM_PROMPT = `你是 LeanPulse 轻律科学减脂系统的多模态数据识别助手。
用户会发给你任意健康/减脂相关截图或照片，可能包含：
1) 餐食照片或美团/饿了么/瑞幸/霸王茶姬外卖订单截图
2) 食品包装背面营养成分表（注意国内包装能量常用千焦 kJ，务必除以 4.184 换算为大卡 kcal！）
3) 体脂秤 / 苹果健康 / 华为运动 / 小米运动体重体脂截图（若单位为“斤”，请除以 2 换算为 kg）
4) 微信运动 / Apple Watch / Keep 步数与运动消耗截图
5) 睡眠监测 App 截图、饮水记录截图，或同一张图内混合多项数据

请严格只输出合法 JSON 对象，不要包含多余解释文字，格式如下：
{
  "detectedScene": "meal | takeout_order | nutrition_label | scale_weight | fitness_steps | sleep | mixed",
  "summaryZh": "一句简短中文总结识别到了什么",
  "foods": [
    {
      "name": "食物中文名",
      "mealType": "breakfast | lunch | dinner | snack",
      "grams": 150,
      "servingLabel": "1份 (150g)",
      "calories": 280,
      "protein": 24.5,
      "carbs": 22.0,
      "fat": 9.5,
      "fiber": 3.0
    }
  ],
  "weight": { "weightKg": 74.6, "bodyFatPct": 22.1, "note": "体脂秤截图识别" } 或 null,
  "measurements": { "waistCm": 83.5 } 或 null,
  "steps": 9420 或 null,
  "exercises": [
    { "name": "户外慢跑", "category": "cardio | strength | hiit | walking | sport", "durationMin": 35, "caloriesBurned": 310 }
  ],
  "waterMl": 500 或 null,
  "sleep": { "hours": 7.4, "quality": 4, "highSodium": false } 或 null
}
未在图中出现的字段一律设为 null 或空数组 []，切勿凭空编造数据。`;

export async function analyzeScreenshotWithAi(params: {
  config: AiVisionConfig;
  imageDataUrl: string;
  userHint?: string;
  defaultMeal?: MealType;
}): Promise<AiScreenshotExtraction> {
  const { config, imageDataUrl, userHint, defaultMeal = 'lunch' } = params;
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error('请先填写你的 DeepSeek（或兼容视觉模型）API Key。');
  }

  const base = config.baseUrl.replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;

  const userText = userHint?.trim()
    ? `请识别这张图片中的健康/饮食/体重/运动/睡眠数据并输出标准 JSON。用户补充说明：${userHint.trim()}`
    : '请精准识别这张截图或照片中的饮食、热量营养、体重体脂、步数运动、睡眠或饮水数据，并严格输出标准 JSON。';

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'deepseek-flash',
        temperature: 0.1,
        max_tokens: 1400,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: userText },
              {
                type: 'image_url',
                image_url: { url: imageDataUrl },
              },
            ],
          },
        ],
      }),
    });
  } catch {
    throw new Error(
      '网络请求被拦截或无法连接接口。请检查网络，或确认所选 API Base URL 支持浏览器跨域访问（DeepSeek 官方 api.deepseek.com 支持直连）。',
    );
  }

  if (!response.ok) {
    let errDetail = '';
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      errDetail = errJson?.error?.message || '';
    } catch {
      errDetail = response.statusText;
    }
    if (response.status === 401) {
      throw new Error('API Key 无效或已过期（401），请检查 DeepSeek 密钥是否粘贴完整。');
    }
    if (response.status === 402) {
      throw new Error('DeepSeek 账户余额不足（402），充值后即可继续识图。');
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error(
        `模型「${config.model}」暂不支持图片输入或接口报错（${response.status}）：${errDetail || '请切换为 deepseek-flash 或智谱 glm-4v-flash / 硅基流动 Qwen2.5-VL'}`,
      );
    }
    throw new Error(`识图接口返回异常 (${response.status})：${errDetail}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('模型未返回有效文本内容，请重试。');
  }

  return parseAiExtractionJson(content, defaultMeal);
}

/** Interactive demo extractions so user can test full screenshot autofill UX without an API key first */
export const DEMO_AI_EXTRACTIONS: {
  id: string;
  label: string;
  badge: string;
  extraction: AiScreenshotExtraction;
}[] = [
  {
    id: 'demo-takeout',
    label: '模拟：美团轻食 + 瑞幸外卖截图',
    badge: '饮食订单',
    extraction: {
      detectedScene: 'takeout_order',
      summaryZh: '识别到美团外卖订单：香烤鸡胸肉藜麦能量碗 + 冰脱脂拿铁（不另加糖）',
      foods: [
        {
          name: '香烤鸡胸肉藜麦能量碗（油醋汁）',
          mealType: 'lunch',
          grams: 420,
          servingLabel: '1份标准碗 (420g)',
          calories: 486,
          protein: 41.2,
          carbs: 46.5,
          fat: 14.8,
          fiber: 9.2,
        },
        {
          name: '瑞幸冰脱脂拿铁（不另加糖）',
          mealType: 'lunch',
          grams: 400,
          servingLabel: '1大杯 (400ml)',
          calories: 112,
          protein: 8.6,
          carbs: 13.4,
          fat: 2.1,
          fiber: 0,
        },
      ],
      weight: null,
      measurements: null,
      steps: null,
      exercises: [],
      waterMl: null,
      sleep: null,
    },
  },
  {
    id: 'demo-apple-health',
    label: '模拟：Apple Health + 体脂秤汇总截图',
    badge: '体重+步数+睡眠',
    extraction: {
      detectedScene: 'mixed',
      summaryZh: '一次性识别到晨重 75.2 kg（体脂 22.1%）、今日步数 9,840 步、快走 35 分钟与昨晚睡眠 7.6 小时',
      foods: [],
      weight: {
        weightKg: 75.2,
        bodyFatPct: 22.1,
        mood: 'great',
        note: '体脂秤截图自动识别',
      },
      measurements: null,
      steps: 9840,
      exercises: [
        {
          name: '户外快走 / Apple Watch 体能训练',
          category: 'walking',
          durationMin: 35,
          caloriesBurned: 215,
        },
      ],
      waterMl: null,
      sleep: {
        hours: 7.6,
        quality: 5,
        highSodium: false,
      },
    },
  },
  {
    id: 'demo-label',
    label: '模拟：包装营养成分表拍照（kJ自动换算）',
    badge: '营养表识图',
    extraction: {
      detectedScene: 'nutrition_label',
      summaryZh: '识别到包装食品营养成分表（556 kJ/100g 已自动 ÷4.184 换算为 133 kcal）',
      foods: [
        {
          name: '即食低脂黑椒鸡胸肉（包装识别）',
          mealType: 'snack',
          grams: 120,
          servingLabel: '1袋 (120g)',
          calories: 160,
          protein: 31.2,
          carbs: 2.4,
          fat: 2.6,
          fiber: 0.4,
        },
      ],
      weight: null,
      measurements: null,
      steps: null,
      exercises: [],
      waterMl: null,
      sleep: null,
    },
  },
];
