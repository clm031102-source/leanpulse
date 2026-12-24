import { EXERCISE_PRESETS, MORE_SPORTS } from '@/data/exercisePresets';
import type { WeightLogEntry } from '@/types/health';

type Locale = 'zh' | 'en';

const EXERCISE_EN = new Map([...EXERCISE_PRESETS, ...MORE_SPORTS].map((e) => [e.name, e.enName]));

export function exerciseLabel(name: string, locale: Locale): string {
  if (locale === 'en') return (EXERCISE_EN.get(name) ?? name).split(' / ')[0];
  // The stored name leads with the gym jargon; people say the other half
  if (name === '器械抗阻 / 力量训练') return '力量训练';
  return name.split(' / ')[0].replace(/\s*\(.*$/, '');
}

/** What to say in place of a streak of nothing. Someone who has records is not on their first day */
export function noStreakLabel(hasEarlierRecords: boolean, locale: Locale): string {
  if (hasEarlierRecords) return locale === 'en' ? 'Pick up from today' : '从今天接着记';
  return locale === 'en' ? 'Day one' : '今天是第一天';
}

export const MOOD_LABEL: Record<NonNullable<WeightLogEntry['mood']>, { zh: string; en: string }> = {
  calm: { zh: '一般', en: 'Normal' },
  great: { zh: '轻松', en: 'Light' },
  tired: { zh: '没睡够', en: 'Tired' },
  bloated: { zh: '有点肿', en: 'Bloated' },
};

/** Default habits keep their stored Chinese names; a renamed or own habit shows as typed */
const HABIT_EN: Record<string, [zh: string, en: string]> = {
  'h-protein': ['优质蛋白达标', 'Enough protein'],
  'h-water': ['喝够 2000ml 水', 'Drink 2,000 ml'],
  'h-steps': ['日常步数 8000+', '8,000 steps'],
  'h-no-sugar-drink': ['戒含糖饮料与夜宵', 'No sugary drinks'],
  'h-sleep': ['睡满 7.5 小时', 'Sleep 7.5 h'],
  'h-log-meals': ['记录三餐与晨重', 'Log meals and weight'],
};

const HABIT_NOTE_EN: Record<string, [zh: string, en: string]> = {
  'h-protein': ['吃到每天蛋白质目标的九成以上', 'Reach at least 90% of the protein target'],
  'h-water': ['分几次喝，别等渴了再喝', 'A little at a time, before you feel thirsty'],
  'h-steps': ['通勤多走一站，饭后走一圈', 'Get off a stop early, and walk after meals'],
  'h-no-sugar-drink': ['换成美式、茶或无糖气泡水', 'Have black coffee, tea or plain sparkling water'],
  'h-sleep': ['睡不够，第二天会更容易饿', 'Short nights make the next day hungrier'],
  'h-log-meals': ['记得越全，算得越准', 'The fuller the log, the better the maths'],
};

/** The line under a habit. Like the names, only the built-in ones are translated */
export function habitNote(habit: { id: string; description: string }, locale: Locale): string {
  const known = HABIT_NOTE_EN[habit.id];
  return locale === 'en' && known?.[0] === habit.description ? known[1] : habit.description;
}

/** With the profile at hand, the water and step habits name the person's own targets */
export function habitLabel(
  habit: { id: string; name: string },
  locale: Locale,
  targets?: { waterTargetMl: number; stepTarget: number },
): string {
  const known = HABIT_EN[habit.id];
  if (!known || known[0] !== habit.name) return habit.name;
  if (targets && habit.id === 'h-water') {
    const ml = targets.waterTargetMl.toLocaleString('en-US');
    return locale === 'en' ? `Drink ${ml} ml` : `喝够 ${ml} 毫升水`;
  }
  if (targets && habit.id === 'h-steps') {
    const n = targets.stepTarget.toLocaleString('en-US');
    return locale === 'en' ? `${n} steps` : `走到 ${n} 步`;
  }
  return locale === 'en' ? known[1] : habit.name;
}
