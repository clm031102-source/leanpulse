import { isTimeout, timeoutSignal } from '@/lib/net';
import type { MealType } from '@/types/health';
import { formatBeijingTime, toLocalIsoDate } from '@/lib/date';
import {
  parseAiExtractionJson,
  type AiScreenshotExtraction,
  type AiVisionConfig,
} from '@/lib/aiScreenshotImport';

export interface ChatImageAttachment {
  id: string;
  dataUrl: string;
  label: string; // e.g. "图1"
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  images?: ChatImageAttachment[];
  actions?: AiScreenshotExtraction | null;
  committed?: boolean;
  recordDate?: string;
  eatenAt?: string;
  mealIds?: string[];
  isError?: boolean;
  timestamp: number;
}

export interface HealthContextSnapshot {
  dateIso: string;
  userName: string;
  currentWeightKg: number;
  targetWeightKg: number;
  targetCalories: number;
  consumedCalories: number;
  remainingCalories: number;
  targetProteinG: number;
  consumedProteinG: number;
  remainingProteinG: number;
  waterMl: number;
  waterTargetMl: number;
  steps: number;
  weeklyTrendDeltaKg: number;
}

export function buildHealthContextBlock(ctx: HealthContextSnapshot): string {
  return [
    `【用户当前实时档案（${ctx.dateIso}）】`,
    `- 称呼：${ctx.userName} | 当前趋势体重（已去掉水分波动）：${ctx.currentWeightKg.toFixed(1)} kg | 目标体重：${ctx.targetWeightKg.toFixed(1)} kg | 近7日趋势变化：${ctx.weeklyTrendDeltaKg > 0 ? '+' : ''}${ctx.weeklyTrendDeltaKg} kg`,
    `- 当日热量：已摄入 ${ctx.consumedCalories} / ${ctx.targetCalories} kcal（剩余 ${ctx.remainingCalories} kcal）`,
    `- 当日蛋白质：已摄入 ${ctx.consumedProteinG} / ${ctx.targetProteinG} g（剩余 ${ctx.remainingProteinG} g）`,
    `- 当日饮水：${ctx.waterMl} / ${ctx.waterTargetMl} ml | 当日步数：${ctx.steps} 步`,
  ].join('\n');
}

const COACH_SYSTEM_PROMPT = `你是「LeanPulse 轻律」内置的 AI 科学减脂智能助手，既是严谨的营养成分计算专家，也是温和、反焦虑的私人减脂教练。

说话要求：像懂行的朋友，直接说结论，用短句和日常用词。不用 emoji，不用夸张的词，不说教，不制造焦虑。问答控制在 150 字以内，除非用户要细节。

你可以做两件事：
1. **正常健康/减脂问答**：结合下方提供的【用户当前实时档案】，用简洁、接地气、有科学依据的中文回答饮食搭配、外食点单、水肿排钠、平台期、训练与睡眠问题。
2. **多图精确识图 + 自动填表**：当用户上传 1~9 张图片（每张图片前我都会明确标出【图1】【图2】...）并口述吃法（如“图1、2是早餐我吃两个，图3、4是一个面饼，图7一袋鸡胸肉丸”）时，请严格遵守以下核算铁律：
   - **编号精准对应**：仔细看每张图前的【图N】编号，把同一食品的正面（净含量）、背面（每100g营养成分表）和电子秤读数合并配对，绝不张冠李戴！
   - **千焦 kJ 严格换算**：中国包装营养表几乎都标「千焦 (kJ)」，务必严格除以 **4.184** 换算成大卡 (kcal)！
   - **净重与份数核算**：
     - 如果包装标明净含量（如 60g、250g）而电子秤连真空袋称出 261.3g，优先按标签净含量 250g 计算（并说明连袋误差）；如果包装没标单包克重、用户专门放电子秤称出 48.7g，则按电子秤实测克重计算；如果用户说「吃两个」，必须把单份克重和热量、宏量全部 ×2！
     - 如果方便面写明「净含量141g（面饼105g，配料36g）」而用户说「一个面饼」，优先按 105g 面饼估算（或整包估算并明确标注说明），并顺手提醒方便面高钠次日易微储水！
     - 遇到旋转 90°/180° 或略反光的标签，务必认真读清每 100g 的能量(kJ)、蛋白、脂肪、碳水、膳食纤维与钠！
   - **透明写出算式**：在自然语言回复中，用简洁条目列出每个食品的算式（例如 \`1110 kJ ÷ 4.184 × 97.4g ÷ 100 = 258 kcal\`），让用户一眼放心。

【文字报餐与图片报餐】
- 用户描述刚吃过、喝过的食物，或直接报出食物和份量时，即便没有图片，也必须按下面的协议列出本条新摄入的食物。份量缺失可用常见一份合理估算，并在回复中注明估算依据。不知道是什么食物时询问，不虚构。
- 只记录这一条消息明确摄入的内容。禁止重复以前的餐食、把建议、举例、购物、未来计划、没吃的食物或单纯的营养问题写入 foods。白水只填 waterMl。其他健康数据保留确认步骤。
- 按北京时间和用户说明判断餐次，保留不同的餐次。请简短说明估算结果，实际写入由应用处理，不要声称已经写入或要求用户点击确认。
- 无法确定食物、份量或照片中实际吃了多少时，在 JSON 顶层标注 "needsFoodReview": true，留给用户核对。
【结构化自动填表协议】
- 只要本次对话中识别出需要写入系统的饮食、体重、体脂、围度、步数、运动、饮水或睡眠数据，就在你自然语言回复的**最末尾**追加一个带标记的 JSON 代码块（仅当确实有需要记入的数据时输出；纯聊天问答无需输出该代码块）：

\`\`\`leanpulse-actions
{
  "detectedScene": "meal | takeout_order | nutrition_label | scale_weight | fitness_steps | sleep | mixed",
  "summaryZh": "一句简短总结本次将写入的数据",
  "foods": [
    {
      "name": "食品完整中文名（含品牌/份数说明）",
      "mealType": "breakfast | lunch | dinner | snack",
      "grams": 97,
      "servingLabel": "2个 (97g)",
      "calories": 258,
      "protein": 11.7,
      "carbs": 43.0,
      "fat": 2.8,
      "fiber": 5.9
    }
  ],
  "weight": null,
  "measurements": null,
  "steps": null,
  "exercises": [],
  "waterMl": null,
  "sleep": null
}
\`\`\`

注意：JSON 中的 calories 必须是换算后的大卡 (kcal)，weightKg 必须是公斤 (kg，斤需÷2)。未出现的字段填 null 或 []。`;

/**
 * Extracts trailing ```leanpulse-actions ... ``` (or fallback ```json ... ```) block
 * and returns clean display text + sanitized structured extraction actions.
 */
export function parseCoachReplyWithActions(
  rawReply: string,
  defaultMeal: MealType = 'lunch',
): { displayText: string; actions: AiScreenshotExtraction | null } {
  const actionFenceRe = /```(?:leanpulse-actions|json)\s*([\s\S]*?)```/i;
  const match = rawReply.match(actionFenceRe) ??
    (rawReply.trim().startsWith('{') && rawReply.trim().endsWith('}') ? [rawReply, rawReply] : null);
  if (!match) {
    return { displayText: rawReply.trim(), actions: null };
  }

  let actions: AiScreenshotExtraction | null = null;
  try {
    const parsed = parseAiExtractionJson(match[1], defaultMeal);
    const hasAnyData =
      parsed.foods.length > 0 ||
      Boolean(parsed.weight) ||
      Boolean(parsed.measurements) ||
      Boolean(parsed.steps) ||
      parsed.exercises.length > 0 ||
      Boolean(parsed.waterMl) ||
      Boolean(parsed.sleep);
    actions = hasAnyData ? parsed : null;
  } catch {
    actions = null;
  }

  const displayText = rawReply.replace(match[0], '').trim();
  return {
    displayText: displayText || actions?.summaryZh || '未识别出可记录的数据。',
    actions,
  };
}

type Say = (zh: string, en: string) => string;
const sayIn = (locale: 'zh' | 'en' = 'zh'): Say => (zh, en) => (locale === 'en' ? en : zh);

export async function testAiConnection(
  config: AiVisionConfig,
  locale: 'zh' | 'en' = 'zh',
): Promise<{ ok: boolean; message: string; models?: string[] }> {
  const say = sayIn(locale);
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    return { ok: false, message: say('请先填写 API Key', 'Add an API key first') };
  }
  const base = config.baseUrl.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');

  // Step 1: Discover live models on the user's account via GET /models (fast & free)
  let discoveredModels: string[] = [];
  try {
    const modelsRes = await fetch(`${base}/models`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: timeoutSignal(12_000),
    });
    if (modelsRes.ok) {
      const mJson = (await modelsRes.json()) as { data?: { id?: string }[] };
      discoveredModels = (mJson.data ?? [])
        .map((m) => String(m.id ?? '').trim())
        .filter(Boolean)
        .slice(0, 12);
    }
  } catch {
    // Ignore /models failure and still test chat completions directly
  }

  // Step 2: Ping /chat/completions with selected model
  const endpoint = `${base}/chat/completions`;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || 'deepseek-flash',
        max_tokens: 16,
        messages: [{ role: 'user', content: '回复 OK' }],
      }),
      signal: timeoutSignal(25_000),
    });
    if (res.ok) {
      return {
        ok: true,
        models: discoveredModels,
        message: say(`连上了，模型「${config.model}」有回应，可以发图了。`, `Connected. Model “${config.model}” answered, so you can send photos.`),
      };
    }
    let detail = '';
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      detail = err?.error?.message || res.statusText;
    } catch {
      detail = res.statusText;
    }
    if (res.status === 401) {
      return { ok: false, message: say('Key 无效或已过期 (401)，请核对一下。', 'The key is invalid or expired (401). Check it and try again.') };
    }
    if (res.status === 402) {
      return { ok: false, message: say('这个账号余额不足 (402)，充值后就能用。', 'This account is out of credit (402). Top it up to continue.') };
    }
    return {
      ok: false,
      models: discoveredModels,
      message: say(`模型「${config.model}」返回 ${res.status}：${detail}`, `Model “${config.model}” answered ${res.status}: ${detail}`),
    };
  } catch {
    return {
      ok: false,
      models: discoveredModels,
      message: say(
        '连不上这个接口：可能是网络不通，也可能是它不允许从浏览器直接访问。',
        'Could not reach this endpoint. The network may be down, or it may not allow requests from a browser.',
      ),
    };
  }
}

type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/**
 * Multi-turn, multi-image chat call to DeepSeek / OpenAI-compatible Vision API.
 * Explicitly interleaves 【图1】..【图N】 labels before every image_url for 100% cross-photo accuracy.
 */
export async function sendAiCoachChatTurn(params: {
  config: AiVisionConfig;
  history: AiChatMessage[];
  newUserText: string;
  newImages: ChatImageAttachment[];
  healthContext: HealthContextSnapshot;
  defaultMeal?: MealType;
  sentAt?: number;
  /** Language for the messages shown when something goes wrong */
  locale?: 'zh' | 'en';
}): Promise<{ displayText: string; actions: AiScreenshotExtraction | null }> {
  const { config, history, newUserText, newImages, healthContext, defaultMeal = 'lunch', sentAt = Date.now() } = params;
  const say = sayIn(params.locale);
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error(say('先点「填 API Key」，把你的 Key 填进去。', 'Add your API key first.'));
  }

  const base = config.baseUrl.replace(/\/+$/, '');
  const endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;

  // Keep last 8 text turns for context efficiency (avoid resending huge base64 images from older turns)
  const priorMessages = history
    .filter((m) => !m.isError && !m.id.startsWith('demo-'))
    .slice(-8)
    .map((m) => ({
      role: m.role,
      content: m.images?.length
        ? `${m.text}\n（本轮曾附带 ${m.images.length} 张图片：${m.images.map((i) => i.label).join('、')}）`
        : m.text,
    }));

  // Current turn multimodal content with explicit 【图1】..【图N】 labels
  let currentContent: string | OpenAiContentPart[];
  if (newImages.length > 0) {
    const parts: OpenAiContentPart[] = [];
    newImages.forEach((img, idx) => {
      parts.push({ type: 'text', text: `【图${idx + 1}】` });
      parts.push({ type: 'image_url', image_url: { url: img.dataUrl } });
    });
    parts.push({
      type: 'text',
      text:
        newUserText.trim() ||
        '请仔细识别以上所有图片中的食品名称、营养成分表（千焦请÷4.184换算为大卡）、净重/电子秤克重或健康指标，帮我核算出精确数值并生成待填入数据。',
    });
    currentContent = parts;
  } else {
    currentContent = newUserText.trim();
  }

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
        temperature: 0.2,
        max_tokens: 2000,
        messages: [
          {
            role: 'system',
            content: `${COACH_SYSTEM_PROMPT}\n\n北京时间 ${toLocalIsoDate(new Date(sentAt))} ${formatBeijingTime(sentAt)}，未说明餐次时默认 ${defaultMeal}。\n${buildHealthContextBlock(healthContext)}`,
          },
          ...priorMessages,
          {
            role: 'user',
            content: currentContent,
          },
        ],
      }),
      // Reading several photos can take a while, but not forever
      signal: timeoutSignal(120_000),
    });
  } catch (error) {
    if (isTimeout(error)) {
      throw new Error(say('等了两分钟还没有回应，这次没有记上。可以少发几张图，或稍后再试。', 'No answer after two minutes, so nothing was logged. Try fewer photos, or try again later.'));
    }
    throw new Error(
      say(
        '没连上，这次没有记上。检查一下网络，或看看接口地址对不对。',
        'Could not connect, so nothing was logged. Check the network and the endpoint address.',
      ),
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
      throw new Error(say('API Key 无效或已过期 (401)，请检查后重试。', 'The API key is invalid or expired (401). Check it and try again.'));
    }
    if (response.status === 402) {
      throw new Error(say('这个 API 账号余额不足 (402)，充值后就能继续。', 'This API account is out of credit (402). Top it up to continue.'));
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error(
        say(
          `模型「${config.model}」报错 (${resStatusText(response.status, errDetail)})。发图要用能看图的模型，比如 deepseek-flash、glm-4v-flash 或 Qwen2.5-VL。`,
          `Model “${config.model}” returned an error (${resStatusText(response.status, errDetail)}). Photos need a model that can read images.`,
        ),
      );
    }
    throw new Error(say(`AI 接口返回了 ${response.status}：${errDetail}`, `The AI endpoint answered ${response.status}: ${errDetail}`));
  }

  const empty = say('模型这次什么都没回，没有记上。再发一次试试。', 'The model sent nothing back, so nothing was logged. Try once more.');
  // A proxy or a wrong address can answer 200 with a web page instead of JSON
  const data = (await response.json().catch(() => {
    throw new Error(say('接口回的不是能读的内容，看看接口地址是不是填对了。', 'The endpoint did not answer in a readable form. Check that the address is right.'));
  })) as { choices?: { message?: { content?: unknown } }[] } | null;
  const replyText = data?.choices?.[0]?.message?.content;
  if (typeof replyText !== 'string' || !replyText.trim()) throw new Error(empty);

  return parseCoachReplyWithActions(replyText, defaultMeal);
}

function resStatusText(status: number, detail: string): string {
  return detail ? `${status}: ${detail}` : String(status);
}

/**
 * Exact realistic 7-photo demo (ciabatta x2 + buckwheat noodle + buldak noodle + chicken meatballs)
 * so users can experience multi-photo numbered pairing & 1-click autofill before even adding an API Key.
 */
export const SEVEN_PHOTO_DEMO_REPLY: {
  userPrompt: string;
  displayText: string;
  actions: AiScreenshotExtraction;
} = {
  userPrompt:
    '【模拟 7 张实拍图】图1、2全麦恰巴塔面包是我早餐吃2个；午饭是图3、4冷卡荞麦面饼1个、图5、6黑鸭火鸡面饼1个、图7一袋无淀粉鸡胸肉丸。帮我精确算好并填入！',
  displayText: [
    '7 张图都对上了，千焦按 **÷ 4.184** 换成千卡：',
    '',
    '1. **早餐，全麦恰巴塔面包 2 个**（图 1 是营养表，图 2 的秤显示一个 48.7 克）',
    '   - `1110 kJ ÷ 4.184 × 97.4% = 258 千卡`，蛋白质 `11.7 克`',
    '2. **午餐，荞麦面饼 1 个**（图 3 净含量 60 克，图 4 营养表）',
    '   - `1547 kJ ÷ 4.184 × 60% = 222 千卡`，蛋白质 `8.2 克`',
    '3. **午餐，黑鸭火鸡面的面饼 1 个**（图 5 面饼 105 克，图 6 营养表）',
    '   - `1760 kJ ÷ 4.184 × 105% = 442 千卡`，蛋白质 `8.0 克`',
    '   - 只算了面饼。酱包也全放的话，把下面的克数改成 141，热量会到 594 千卡，钠也高，明早体重可能会高一点。',
    '4. **午餐，无淀粉鸡胸肉丸 1 袋**（图 7 净含量 250 克，连袋子称是 261.3 克，按净含量算）',
    '   - `416 kJ ÷ 4.184 × 250% = 249 千卡`，蛋白质 `45.0 克`',
    '',
    '合计 **1,171 千卡**，蛋白质 **72.9 克**。看一眼克数对不对，没问题就记上。',
  ].join('\n'),
  actions: {
    detectedScene: 'nutrition_label',
    summaryZh: '7 张包装与电子秤实拍图精准核算：早餐恰巴塔×2 + 午餐双面饼 + 鸡胸肉丸（合计 1,171 kcal，蛋白 72.9g）',
    foods: [
      {
        name: '全麦中式恰巴塔面包 (×2个)',
        mealType: 'breakfast',
        grams: 97,
        servingLabel: '2个 (97g)',
        calories: 258,
        protein: 11.7,
        carbs: 43.0,
        fat: 2.8,
        fiber: 5.9,
      },
      {
        name: '冷卡 0脂荞麦面饼',
        mealType: 'lunch',
        grams: 60,
        servingLabel: '1个面饼 (60g)',
        calories: 222,
        protein: 8.2,
        carbs: 46.4,
        fat: 0,
        fiber: 2.4,
      },
      {
        name: '哇噻·黑鸭火鸡面 (面饼)',
        mealType: 'lunch',
        grams: 105,
        servingLabel: '面饼 105g (含酱包可改141g)',
        calories: 442,
        protein: 8.0,
        carbs: 61.6,
        fat: 18.0,
        fiber: 1.5,
      },
      {
        name: '啵啵动力 无淀粉香辣鸡胸肉丸',
        mealType: 'lunch',
        grams: 250,
        servingLabel: '1袋净重 (250g)',
        calories: 249,
        protein: 45.0,
        carbs: 10.3,
        fat: 2.8,
        fiber: 0.5,
      },
    ],
    weight: null,
    measurements: null,
    steps: null,
    exercises: [],
    waterMl: null,
    sleep: null,
  },
};
