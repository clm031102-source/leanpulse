import { deviceIsOnBeijingTime } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { NEWS_VERSION, SAYINGS } from '@/lib/news';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Modal } from '@/components/ui/Primitives';

interface Item {
  title: string;
  text: string;
  action?: { label: string; run: () => void };
}

const [LIFT_ZH, SHARED_ZH, OWN_ZH, DAYS_ZH] = SAYINGS.zh;
const [LIFT_EN, SHARED_EN, OWN_EN, DAYS_EN] = SAYINGS.en;

export function WhatsNewModal() {
  const locale = useLocale();
  const setNewsOpen = useHealthStore((s) => s.setNewsOpen);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const synced = useHealthStore((s) => s.cloudSyncEnabled);
  const clock = useHealthStore((s) => s.profile.clock);
  const close = () => setNewsOpen(false);

  const items: Item[] = [
    {
      title: tr(locale, '记力量', 'Strength sets'),
      text: tr(
        locale,
        `说“${LIFT_ZH}”就行。「趋势」里的「身体」会告诉你，体重在掉，力量守没守住。`,
        `Say “${LIFT_EN}”. Under Trends, Body shows whether your strength holds while the weight comes down.`,
      ),
      action: {
        label: tr(locale, '试一句', 'Try it'),
        run: () => {
          close();
          openQuickLog({ text: tr(locale, LIFT_ZH, LIFT_EN) });
        },
      },
    },
    {
      title: tr(locale, '话可以说得更随便', 'Say it your way'),
      text: tr(
        locale,
        `“${SHARED_ZH}”“${OWN_ZH}”“${DAYS_ZH}”都听得懂。认错的食物点名字换掉，下次就记得。`,
        `“${SHARED_EN}”, “${OWN_EN}” and “${DAYS_EN}” all work. Tap a food it got wrong, pick the right one, and it remembers.`,
      ),
    },
    {
      title: tr(locale, '习惯自己打勾', 'Habits tick themselves'),
      text: tr(
        locale,
        '蛋白质、喝水、步数、睡眠和记全三餐，都按你的记录来，不用再点。',
        'Protein, water, steps, sleep and a full day of meals follow your log. Nothing to tap.',
      ),
    },
    {
      title: tr(locale, '记错了改得回来', 'Mistakes can be undone'),
      text: tr(
        locale,
        '点开任何一条都能整条改。每天还会自动留一份存档，在「方案和数据」里可以回到那一天。',
        'Open any entry to change all of it. A copy is also kept every day, and Plan & data can take you back to it.',
      ),
    },
    {
      title: tr(locale, '几样食物算得更准了', 'A few foods are counted better'),
      text: tr(
        locale,
        '一碗米饭按 200 克算，以前是 150 克。拿铁按全脂奶算，酸奶按加糖的算。以前记的不会变。',
        'A bowl of rice is 200 g now; it was 150 g. A latte has whole milk, and yogurt is sweetened. What you logged before stays as it was.',
      ),
    },
    ...(synced
      ? [{
          title: tr(locale, '几台设备都更新一下', 'Update your other devices'),
          text: tr(locale, '还在用 3.0 的设备，同步时可能把你改过的记录改回去。', 'A device still on 3.0 may undo your edits when it syncs.'),
        }]
      : []),
    ...(clock === undefined && !deviceIsOnBeijingTime()
      ? [{
          title: tr(locale, '一天按哪里的时间算', 'Whose clock your days follow'),
          text: tr(locale, '现在按北京时间，也可以改成按这台设备的时间。', 'Beijing time for now. They can follow this device instead.'),
          action: {
            label: tr(locale, '去改', 'Change it'),
            run: () => {
              close();
              setActiveTab('plan');
            },
          },
        }]
      : []),
  ];

  return (
    <Modal open onClose={close} title={tr(locale, `${NEWS_VERSION} 有什么新的`, `What is new in ${NEWS_VERSION}`)}>
      <ul className="divide-y divide-line border-y border-line-2">
        {items.map((item) => (
          <li key={item.title} className="flex items-start justify-between gap-4 py-3.5">
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-ink">{item.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-2">{item.text}</p>
            </div>
            {item.action && (
              <Button size="sm" variant="subtle" className="shrink-0" onClick={item.action.run}>{item.action.label}</Button>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end">
        <Button onClick={close}>{tr(locale, '好', 'OK')}</Button>
      </div>
    </Modal>
  );
}
