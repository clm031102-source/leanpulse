export interface Center {
  zh: string;
  en: string;
  kcal: number;
}

/** What the figure in the yolk stands for. A day that is over has nothing left to eat, and one without records says nothing about it */
export function centerOf(when: 'past' | 'today' | 'ahead', meals: number, eatenKcal: number, targetKcal: number): Center {
  const left = Math.round(targetKcal - eatenKcal);
  const kcal = Math.abs(left);
  if (when === 'today') return left < 0 ? { zh: '多吃了', en: 'Over by', kcal } : { zh: '还能吃', en: 'Left today', kcal };
  if (when === 'ahead') return left < 0 ? { zh: '多排了', en: 'Over by', kcal } : { zh: '能吃', en: 'To eat', kcal };
  if (meals === 0) return { zh: '目标', en: 'Target', kcal: Math.round(targetKcal) };
  return left < 0 ? { zh: '比目标多', en: 'Over target', kcal } : { zh: '比目标少', en: 'Under target', kcal };
}

/** The same figure once what is being typed has been eaten */
export function centerAfter(when: 'past' | 'today' | 'ahead', eatenKcal: number, targetKcal: number): Center {
  const left = Math.round(targetKcal - eatenKcal);
  const kcal = Math.abs(left);
  if (when !== 'today') return centerOf(when, 1, eatenKcal, targetKcal);
  return left < 0 ? { zh: '吃完会多', en: 'Over after this', kcal } : { zh: '吃完还能吃', en: 'Left after this', kcal };
}
