import type { UserProfile } from '@/types/health';

/** What the body is mostly running on, by hours since the last meal */
const STAGES: { fromHours: number; zh: string; en: string }[] = [
  { fromHours: 0, zh: '还在消化上一餐', en: 'Still digesting the last meal' },
  { fromHours: 4, zh: '血糖平稳，身体在用肝糖原', en: 'Blood sugar is steady; running on stored glycogen' },
  { fromHours: 12, zh: '肝糖原变少，用脂肪供能的比例在上升', en: 'Glycogen is running low; more energy comes from fat' },
  { fromHours: 16, zh: '以脂肪供能为主。减不减脂仍看全天总量，不必硬撑', en: 'Mostly running on fat. Total intake still decides weight, so do not push through' },
];

export function fastingStageText(elapsedHours: number): { zh: string; en: string } {
  let current = STAGES[0];
  for (const s of STAGES) if (elapsedHours >= s.fromHours) current = s;
  return current;
}

export function getProtocolHours(protocol: UserProfile['fastingProtocol'], customHours: number): number {
  switch (protocol) {
    case '14:10':
      return 14;
    case '16:8':
      return 16;
    case '18:6':
      return 18;
    case '20:4':
      return 20;
    default:
      return Math.max(10, Math.min(24, customHours || 16));
  }
}
