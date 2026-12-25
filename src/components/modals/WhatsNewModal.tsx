import { hasAiKey } from '@/lib/aiKey';
import { deviceIsOnBeijingTime } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { NEWS_VERSION, SAYINGS } from '@/lib/news';
import { useLocale } from '@/lib/useLocale';
import { openAiSettings } from '@/store/useAsk';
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
  const cueHome = useHealthStore((s) => s.cueHome);
  const synced = useHealthStore((s) => s.cloudSyncEnabled);
  const clock = useHealthStore((s) => s.profile.clock);
  const close = () => setNewsOpen(false);

  const items: Item[] = [
    {
      title: tr(locale, '首页就能做完一天的事', 'The whole day on the first page'),
      text: tr(
        locale,
        '吃的、喝的、体重、步数、运动和睡眠，都在蛋的旁边点一下就记，不再弹窗。常吃的点一下，会掉进蛋黄里。',
        'Food, water, weight, steps, workouts and sleep are logged right around the egg, with no windows. Tap a usual food and it drops into the yolk.',
      ),
      action: {
        label: tr(locale, '放一遍', 'Play it'),
        run: () => cueHome('replay'),
      },
    },
    {
      title: tr(locale, '一天可以拖着看', 'Drag through the day'),
      text: tr(
        locale,
        '拖动太阳，回看这一天是怎么过来的。左右划蛋，换一天。点蛋黄，翻到成分表。',
        'Drag the sun to see how the day went. Swipe the egg to change the day. Tap the yolk for the nutrition label.',
      ),
    },
    {
      title: tr(locale, '拍照和提问也在首页', 'Photos and questions, right here'),
      text: tr(
        locale,
        '照片就在蛋的旁边看，核对完掉进蛋黄。问一句“今晚火锅怎么点”，也在这里回答。用的是你自己的 AI Key。',
        'Photos are read next to the egg, checked, and dropped into the yolk. Ask “what to order for hot pot tonight” and the answer comes here too. Both use your own AI key.',
      ),
      ...(hasAiKey() ? {} : {
        action: {
          label: tr(locale, '去填 Key', 'Add a key'),
          run: () => {
            close();
            openAiSettings();
          },
        },
      }),
    },
    {
      title: tr(locale, '体重有了一条路', 'Your weight has a road'),
      text: tr(
        locale,
        '往下滑，拖动蛋黄，看过去哪天多重，也看以后大概多重。',
        'Scroll down and drag the yolk: back to any day, or ahead to where you are going.',
      ),
      action: {
        label: tr(locale, '去看看', 'Show me'),
        run: () => cueHome('road'),
      },
    },
    {
      title: tr(locale, '能记力量，话也能随便说', 'Strength sets, said your way'),
      text: tr(
        locale,
        `“${LIFT_ZH}”“${SHARED_ZH}”“${OWN_ZH}”“${DAYS_ZH}”都听得懂。认错的点名字换掉，下次就记得。`,
        `“${LIFT_EN}”, “${SHARED_EN}”, “${OWN_EN}” and “${DAYS_EN}” all work. Tap a food it got wrong, pick the right one, and it remembers.`,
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
      title: tr(locale, '少点几下，错了也改得回来', 'Fewer taps, and nothing is final'),
      text: tr(
        locale,
        '习惯按你的记录自己打勾。每一条都能整条改。每天自动留一份存档，在「方案和数据」里可以回到那一天。',
        'Habits tick themselves from your log. Any entry can be changed as a whole. A copy is kept every day, and Plan & data can take you back to it.',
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
