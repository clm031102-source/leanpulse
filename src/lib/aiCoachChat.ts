import type { MealType } from '@/types/health';
import { clockName, formatTime, toLocalIsoDate } from '@/lib/date';
import { say } from '@/lib/say';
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
  /** Null when the scale has not been used enough lately to say */
  weeklyTrendDeltaKg: number | null;
  /** kg per week they plan: negative to lose, 0 to hold */
  weeklyGoalKg?: number;
  /** Recent strength work in a line or two, when there is any */
  training?: string;
}

export function buildHealthContextBlock(ctx: HealthContextSnapshot): string {
  return [
    `【用户当前实时档案（${ctx.dateIso}）】`,
    `- 称呼：${ctx.userName} | 当前趋势体重（已去掉水分波动）：${ctx.currentWeightKg.toFixed(1)} kg | 目标体重：${ctx.targetWeightKg.toFixed(1)} kg | 近7日趋势变化：${ctx.weeklyTrendDeltaKg === null ? '最近没怎么称，不清楚' : `${ctx.weeklyTrendDeltaKg > 0 ? '+' : ''}${ctx.weeklyTrendDeltaKg} kg`}`,
    ...(ctx.weeklyGoalKg === undefined ? [] : [`- 计划：${ctx.weeklyGoalKg === 0 ? '保持现在的体重，不是减重' : `每周${ctx.weeklyGoalKg < 0 ? '减' : '增'} ${Math.abs(ctx.weeklyGoalKg)} kg`}`]),
    `- 当日热量：已摄入 ${ctx.consumedCalories} / ${ctx.targetCalories} kcal（剩余 ${ctx.remainingCalories} kcal）`,
    `- 当日蛋白质：已摄入 ${ctx.consumedProteinG} / ${ctx.targetProteinG} g（剩余 ${ctx.remainingProteinG} g）`,
    `- 当日饮水：${ctx.waterMl} / ${ctx.waterTargetMl} ml | 当日步数：${ctx.steps} 步`,
    ...(ctx.training ? [`- 力量训练：${ctx.training}`] : []),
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
- 按下面给出的当前时间和用户说明判断餐次，保留不同的餐次。请简短说明估算结果，实际写入由应用处理，不要声称已经写入或要求用户点击确认。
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
    displayText: displayText || actions?.summaryZh || say('未识别出可记录的数据。', 'Nothing to log was found.'),
    actions,
  };
}

export async function testAiConnection(
  config: AiVisionConfig,
): Promise<{ ok: boolean; message: string; models?: string[] }> {
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    return { ok: false, message: say('请先填写 API Key', 'Enter an API key first') };
  }
  const base = config.baseUrl.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');

  // Step 1: Discover live models on the user's account via GET /models (fast & free)
  let discoveredModels: string[] = [];
  try {
    const modelsRes = await fetch(`${base}/models`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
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
    });
    if (res.ok) {
      return {
        ok: true,
        models: discoveredModels,
        message: say(`连上了，模型「${config.model}」响应正常，可以直接发图。`, `Connected. ${config.model} is answering, so photos will work.`),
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
      return { ok: false, message: say('密钥无效或已过期 (401)，请核对 API Key。', 'The key is invalid or expired (401).') };
    }
    if (res.status === 402) {
      return { ok: false, message: say('账户余额不足 (402)，充值后即可使用。', 'The account is out of credit (402).') };
    }
    const modelHint =
      discoveredModels.length > 0
        ? say(` 当前 Key 可用模型：${discoveredModels.join(', ')}（可点下方标签一键切换）`, ` Models this key can use: ${discoveredModels.join(', ')}. Tap one below to switch.`)
        : '';
    return {
      ok: false,
      models: discoveredModels,
      message: say(`模型「${config.model}」返回 ${res.status}：${detail}。${modelHint}`, `${config.model} answered ${res.status}: ${detail}.${modelHint}`),
    };
  } catch {
    return {
      ok: false,
      models: discoveredModels,
      message: say('网络无法连通或被跨域拦截，请检查网络或确认使用支持浏览器直连的接口。', 'Could not reach the provider. Check the network, or whether it allows calls from a browser.'),
    };
  }
}

const PATIENCE_MS = 120_000;

interface Turn {
  config: AiVisionConfig;
  history: AiChatMessage[];
  newUserText: string;
  newImages: ChatImageAttachment[];
  healthContext: HealthContextSnapshot;
  defaultMeal?: MealType;
  sentAt?: number;
}

interface Answer {
  displayText: string;
  actions: AiScreenshotExtraction | null;
}

type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/**
 * Multi-turn, multi-image chat call to DeepSeek / OpenAI-compatible Vision API.
 * Explicitly interleaves 【图1】..【图N】 labels before every image_url for 100% cross-photo accuracy.
 */
async function askProvider(params: Turn, signal: AbortSignal): Promise<Answer> {
  const { config, history, newUserText, newImages, healthContext, defaultMeal = 'lunch', sentAt = Date.now() } = params;
  const apiKey = config.apiKey.trim();
  if (!apiKey) {
    throw new Error(say('先在右上角填 API Key，再发照片或提问。', 'Add an API key at the top right before sending photos or questions.'));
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
      signal,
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
            content: `${COACH_SYSTEM_PROMPT}${say('', '\n\n用户的界面是英文：自然语言回复、summaryZh、食品名和 servingLabel 都用英文写。')}\n\n${clockName('zh') ?? '当地时间'} ${toLocalIsoDate(new Date(sentAt))} ${formatTime(sentAt)}，未说明餐次时默认 ${defaultMeal}。\n${buildHealthContextBlock(healthContext)}`,
          },
          ...priorMessages,
          {
            role: 'user',
            content: currentContent,
          },
        ],
      }),
    });
  } catch {
    throw new Error(
      say(
        '请求失败，请检查网络连接或接口地址是否正确（DeepSeek 官方 https://api.deepseek.com/v1 支持浏览器直连）。',
        'The request failed. Check the network and the endpoint (DeepSeek: https://api.deepseek.com/v1 allows browser calls).',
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
      throw new Error(say('API Key 无效或已过期 (401)，请检查后重试。', 'The API key is invalid or expired (401).'));
    }
    if (response.status === 402) {
      throw new Error(say('API 账户余额不足 (402)，充值后即可继续对话。', 'The API account is out of credit (402).'));
    }
    if (response.status === 400 || response.status === 404) {
      throw new Error(
        say(
          `模型「${config.model}」报错 (${resStatusText(response.status, errDetail)})。识图要用能看图的模型，比如 deepseek-flash、glm-4v-flash 或 Qwen2.5-VL。`,
          `${config.model} returned an error (${resStatusText(response.status, errDetail)}). Photos need a vision model such as deepseek-flash, glm-4v-flash or Qwen2.5-VL.`,
        ),
      );
    }
    throw new Error(say(`AI 接口返回异常 (${response.status})：${errDetail}`, `The AI service returned ${response.status}: ${errDetail}`));
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const replyText = data?.choices?.[0]?.message?.content;
  if (!replyText) {
    throw new Error(say('模型返回内容为空，请重试。', 'The model sent back nothing. Try again.'));
  }

  return parseCoachReplyWithActions(replyText, defaultMeal);
}

/** Only one question is out at a time, so one that is never answered must not hold up the rest */
export async function sendAiCoachChatTurn(turn: Turn): Promise<Answer> {
  const patience = new AbortController();
  const timer = setTimeout(() => patience.abort(), PATIENCE_MS);
  try {
    return await askProvider(turn, patience.signal);
  } catch (e) {
    if (patience.signal.aborted) {
      throw new Error(say('等了两分钟没有回音，先停下了。检查一下网络，再试一次。', 'No answer for two minutes, so this was stopped. Check the network and try again.'));
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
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
  en: { userPrompt: string; displayText: string; names: [name: string, serving: string][] };
} = {
  en: {
    userPrompt:
      '[Seven sample photos] Photos 1 and 2 are wholewheat ciabatta, I had 2 for breakfast. Lunch was one buckwheat noodle cake (3, 4), one instant noodle cake (5, 6) and a bag of chicken meatballs (7). Work it out and fill it in.',
    displayText: [
      'All seven photos match up. Kilojoules become kcal at **÷ 4.184**:',
      '',
      '1. **Breakfast, 2 wholewheat ciabatta** (photo 1 is the label, photo 2 shows 48.7 g each)',
      '   - `1110 kJ ÷ 4.184 × 97.4% = 258 kcal`, protein `11.7 g`',
      '2. **Lunch, 1 buckwheat noodle cake** (60 g net in photo 3, label in photo 4)',
      '   - `1547 kJ ÷ 4.184 × 60% = 222 kcal`, protein `8.2 g`',
      '3. **Lunch, 1 instant noodle cake** (105 g in photo 5, label in photo 6)',
      '   - `1760 kJ ÷ 4.184 × 105% = 442 kcal`, protein `8.0 g`',
      '   - Noodles only. With the whole sauce packet, change the weight below to 141 g: 594 kcal, and salty enough to show on the scale tomorrow.',
      '4. **Lunch, 1 bag of chicken meatballs** (250 g net in photo 7; 261.3 g with the bag, so the label counts)',
      '   - `416 kJ ÷ 4.184 × 250% = 249 kcal`, protein `45.0 g`',
      '',
      'Total **1,171 kcal**, **72.9 g** of protein. Check the weights, then log them.',
    ].join('\n'),
    names: [['Wholewheat ciabatta (2)', '2 (97 g)'], ['Buckwheat noodle cake', '1 cake (60 g)'], ['Instant noodles, cake only', 'cake 105 g (141 g with sauce)'], ['Chicken meatballs', '1 bag (250 g)']],
  },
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
