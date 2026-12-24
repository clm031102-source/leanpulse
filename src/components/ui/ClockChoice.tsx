import { deviceIsOnBeijingTime } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useWallClock } from '@/lib/useNow';
import type { UserProfile } from '@/types/health';
import { cn } from '@/lib/cn';

/** Asked only where it matters: on a device whose own clock is not on Beijing time */
export function ClockChoice({ value, onChange }: { value: UserProfile['clock']; onChange: (clock: UserProfile['clock']) => void }) {
  const locale = useLocale();
  const now = useWallClock();
  if (deviceIsOnBeijingTime(now) && value === undefined) return null;
  const at = (timeZone?: string) => now.toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
  return (
    <fieldset>
      <legend className="text-xs text-ink-2">{tr(locale, '一天按哪里的时间算', 'Whose clock your days follow')}</legend>
      <div className="mt-2 grid grid-cols-2 gap-1">
        {(
          [
            { id: undefined, name: tr(locale, '北京时间', 'Beijing time'), time: at('Asia/Shanghai') },
            { id: 'device', name: tr(locale, '这台设备', 'This device'), time: at() },
          ] as const
        ).map((o) => (
          <button
            key={o.name}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={cn(
              'flex w-full cursor-pointer items-baseline justify-between gap-2 rounded-xl px-3.5 py-2.5 text-left text-sm transition',
              value === o.id ? 'bg-ink text-canvas' : 'bg-ink/6 text-ink hover:bg-ink/10',
            )}
          >
            <span className="font-medium">{o.name}</span>
            <span className="tabular-nums text-xs opacity-75">{o.time}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
