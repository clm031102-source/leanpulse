import { lowestHealthyKg } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { useLocale } from '@/lib/useLocale';

/** Says where underweight begins, next to a goal that lies below it */
export function HealthyFloor({ heightCm, unit }: { heightCm: number; unit: WeightUnit }) {
  const locale = useLocale();
  const lowest = formatWeight(lowestHealthyKg(heightCm), unit, 1);
  return (
    <p className="rounded-2xl bg-brine/16 px-4 py-3 text-sm text-brine-t">
      {tr(locale, `按你的身高，低于 ${lowest} 就偏瘦了。目标定在这上面更好。`, `For your height, anything under ${lowest} is underweight. A goal above that is better.`)}
    </p>
  );
}
