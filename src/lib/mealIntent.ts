import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { addDaysIso, dateTimeMs, formatTime, toLocalIsoDate } from '@/lib/date';
import { mealTimePhrases, parseQuickMealText, spokenText } from '@/lib/smartMealParser';
import type { MealType } from '@/types/health';

export interface MealIntent {
  kind: 'log' | 'review' | 'skip';
  date: string;
  at: number;
  mealType?: MealType;
  explicitTime: boolean;
}

// A model-generated food list is not evidence that the user ate it.
function classify(text: string, hasImages: boolean, mealType?: MealType): MealIntent['kind'] {
  if (!text) return hasImages ? 'review' : 'skip';
  const optOut = /(?:不要|不用|不需要|不必|不|别|禁止)(?:再|帮我|给我|自动|直接)*(?:记|录|填|加|保存|入账|登记)|取消|撤销|删除|已(?:经)?记(?:过|了|录)/;
  const negative = /没(?:有)?(?:来得及|打算|想|准备)?(?:吃|喝|用餐|进食)|不(?:曾|想|能|打算)?[吃喝]|没动|没碰|未(?:吃|喝|进食)|\b(?:didn't|did not|don't|do not|haven't|never|remove|undo)\b/i;
  const hypothetical = /如果|假设|假如|比如|例如|例子|模拟|示例|演示|打算|计划|准备|提醒|想[吃喝试]|将要|要[吃喝]|待会|等会|稍后|明[天早晚日]|后天|下[周次顿餐]|一会儿?|每天|平时|通常|\b(?:if|example|plan|planning|tomorrow|want|will|usually)\b/i;
  if (optOut.test(text) || negative.test(text) || hypothetical.test(text)) return 'skip';
  if (/改成|改为|换成|更正|其实|不是|错了|朋友|同事|家人|爸|妈|孩子|同学|[他她你](?:刚|也|已|已经)?[吃喝]|\b(?:he|she|they|you)\s+(?:ate|had|drank)\b/i.test(text)) {
    return 'review';
  }
  const question = /[?吗么呢]|推荐|建议|点评|评价|能否|可以|能不能|能[吃喝]|多少|几[个克杯碗卡]|哪[个些种]|如何|估算|分析|查询|查看|看[看下]|查一下|该不该|适合|合适|会不会|怎么样|好不好|行不行|\b(?:should|could|can|would|what|when|how|recommend)\b/i;
  const reported = /[吃喝](?:了|完|过|下|的是)|(?:刚刚?|刚才|已经|正在)[吃喝]|\b(?:ate|had|drank)\b/i;
  // Keep a clear first-person fact even if it precedes a follow-up question.
  const first = text.split(/[,。;!，\n]/, 1)[0];
  if ((reported.test(first) || /^(?:请)?(?:帮我|给我)?(?:记下|记一|记录|补记|补录|填入)/.test(first)) &&
      !question.test(first)) return 'log';
  if (question.test(text)) return 'skip';
  if (reported.test(text) || /我[吃喝]|记下|记上|记个|记一|记录|补记|补录|记入|记到|入账|填入|登记|帮我记|给我记|\b(?:log|record)\b/i.test(text)) {
    return 'log';
  }
  if (/热量|营养|卡路里|配料|标签|识别|对比|每100|每份|包装|订单|菜单|食谱|买了|点了|照片/.test(text)) {
    return 'review';
  }
  // Short diary entries such as “早餐 两个鸡蛋”, “150g 牛排” and “香蕉”.
  const portion = /(?:\d+(?:\.\d+)?|[半一两二三四五六七八九十])\s*(?:个|颗|只|片|块|碗|杯|份|勺|袋|包|根|盒|罐|盘|把|瓶|克|g|ml|毫升)|\b(?:an?|one|two|three|four|half|\d+)\s+(?:[a-z]+\s+)?(?:cups?|bowls?|slices?|pieces?|glass(?:es)?|cans?|bottles?|plates?|servings?|scoops?|oz)\b/i;
  if (hasImages || /选择|备选|考虑|还剩|给别人|打包|买|囤|库存|还没/.test(text)) return 'review';
  if (mealType || portion.test(text)) return 'log';
  // A bare "火锅" may be a topic rather than a meal; a bare "香蕉" is an entry
  const foods = parseQuickMealText(text, BUILTIN_FOODS);
  if (foods.length && foods.every((f) => f.food.category !== 'takeout')) return 'log';
  return 'review';
}

function clockNumber(raw: string): number {
  if (/^\d+$/.test(raw)) return Number(raw);
  const digits = raw.replace(/两/g, '二').replace(/[零一二三四五六七八九]/g, (c) =>
    String('零一二三四五六七八九'.indexOf(c)),
  );
  const parts = digits.split('十');
  if (parts.length === 1) return Number(digits);
  return parts.length === 2 ? Number(parts[0] || 1) * 10 + Number(parts[1]) : NaN;
}

function readClock(text: string, match: RegExpMatchArray): string {
  let hour = clockNumber(match[1]);
  const minuteText = match[2] ?? match[3] ?? '0';
  const minute = minuteText === '半' ? 30 : clockNumber(minuteText);
  const before = text.slice(0, match.index);
  const after = text.slice((match.index ?? 0) + match[0].length);
  if (hour < 12 && (/下午|傍晚|晚上|晚餐|晚饭|[昨今前]晚|夜里/.test(before) || /^\s*pm\b/i.test(after))) hour += 12;
  else if (hour < 6 && /中午|午餐|午饭/.test(before)) hour += 12;
  else if (hour === 12 && (/凌晨|午夜/.test(before) || /^\s*am\b/i.test(after))) hour = 0;
  return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
}

/** Anchor to send time, never the time a network response happens to arrive. */
export function resolveMealIntent(
  input: string,
  selectedDate: string,
  nowMs: number,
  hasImages = false,
): MealIntent {
  const text = spokenText(input);
  const { dates: calendarDates, ago, clocks, meals } = mealTimePhrases(text);
  const today = toLocalIsoDate(new Date(nowMs));
  const dates = new Set<string>();
  if (/今[天日早晚夜]|\btoday\b/i.test(text)) dates.add(today);
  if (/昨[天日早晚夜]|\byesterday\b/i.test(text)) dates.add(addDaysIso(today, -1));
  if (/前[天晚]/.test(text)) dates.add(addDaysIso(today, -2));
  for (const { year = today.slice(0, 4), month, day } of calendarDates) {
    dates.add([year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-'));
  }
  const immediate = /刚刚|刚才|刚[吃喝]|现在|\bjust\b/i.test(text);
  const explicitTime = immediate || clocks.length > 0 || ago.length > 0;
  const mealType = meals.length === 1 ? meals[0] : undefined;
  let kind = classify(text, hasImages, mealType);
  let date = dates.size === 1 ? [...dates][0] : immediate ? today : selectedDate;
  let at = date === today ? nowMs : dateTimeMs(date, formatTime(nowMs));
  if (clocks.length === 1) at = dateTimeMs(date, readClock(text, clocks[0]));
  if (ago.length === 1) {
    const amount = ago[0][1] === '半' ? 0.5 : clockNumber(ago[0][1]);
    at = nowMs - amount * (ago[0][2] === '小时' ? 3_600_000 : 60_000);
    date = toLocalIsoDate(new Date(at));
    if (dates.size) dates.add(date);
  }
  const uncertain = dates.size > 1 || clocks.length + ago.length > 1 ||
    (meals.length > 1 && !/[?？]/.test(text)) ||
    /[吃喝]了?\s*(?:一点|几口|一些|少许)|不确定|忘了|记不清|一部分/.test(text) ||
    /上周|上个|星期|周[一二三四五六日天]|大前天|前几天|[天日]前|前阵子|几小时前/.test(text) ||
    (dates.size === 0 && /\d+[号日月]/.test(text)) ||
    (clocks.length === 0 && /\d+:\d/.test(text));
  if (!Number.isFinite(at)) {
    date = selectedDate;
    at = date === today ? nowMs : dateTimeMs(date, formatTime(nowMs));
    if (kind === 'log') kind = 'review';
  }
  if (kind === 'log' && (uncertain || at > nowMs)) kind = 'review';
  return { kind, date, at, mealType, explicitTime: explicitTime && kind === 'log' };
}
