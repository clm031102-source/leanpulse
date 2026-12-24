import { useState } from 'react';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { tr } from '@/lib/i18n';
import { cn } from '@/lib/cn';

type Pair = [zh: string, en: string];
interface Place {
  id: string;
  title: Pair;
  order: Pair[];
  skip: Pair[];
  say: Pair;
  /** A typical plate ordered this way; an estimate, shown as one */
  plate: { name: Pair; calories: number; protein: number; carbs: number; fat: number; fiber: number };
}

const PLACES: Place[] = [
  {
    id: 'hotpot',
    title: ['火锅', 'Hotpot'],
    order: [['清汤、番茄或菌汤锅底', 'Clear, tomato or mushroom broth'], ['鲜切牛肉、虾滑、毛肚、鸭血', 'Sliced beef, shrimp paste, tripe'], ['魔芋丝、菌菇、绿叶菜', 'Konjac, mushrooms, greens'], ['蘸料用小米辣、蒜泥、醋和一点生抽', 'Chilli, garlic, vinegar and a little soy']],
    skip: [['麻酱油碟，一碟能有 300 千卡', 'Sesame oil dip, up to 300 kcal'], ['响铃卷、油豆皮、午餐肉，很吸油', 'Fried tofu skin and luncheon meat soak up oil']],
    say: ['鸳鸯锅，一边要清汤。', 'Split pot, one side clear broth.'],
    plate: { name: ['清汤火锅', 'Clear-broth hotpot'], calories: 580, protein: 58, carbs: 26, fat: 24, fiber: 8 },
  },
  {
    id: 'malatang',
    title: ['麻辣烫、冒菜', 'Malatang'],
    order: [['番茄汤或骨汤，汤别喝', 'Tomato or bone broth, leave the soup'], ['两份肉蛋：牛肉卷、虾仁、鸡蛋', 'Two proteins: beef, shrimp, egg'], ['三份绿叶菜和菌菇', 'Three greens or mushrooms'], ['主食选玉米或少量红薯粉', 'Corn or a little glass noodle']],
    skip: [['两勺麻酱加红油', 'Two spoons of sesame paste and chilli oil'], ['油面筋、鱼豆腐、撒尿牛丸', 'Fried gluten, fish tofu, juicy meatballs']],
    say: ['麻酱单独放，半勺就行。', 'Sesame paste on the side, half a spoon.'],
    plate: { name: ['清汤麻辣烫', 'Clear malatang'], calories: 450, protein: 36, carbs: 42, fat: 14, fiber: 9 },
  },
  {
    id: 'cafe',
    title: ['咖啡、奶茶', 'Coffee and tea'],
    order: [['冰美式，十几千卡', 'Iced americano, about 12 kcal'], ['脱脂拿铁不加糖，115 千卡左右', 'Skim latte, no sugar, about 115 kcal'], ['轻乳茶不另加糖，155 千卡左右', 'Light milk tea, no added sugar, about 155 kcal'], ['乌龙、茉莉这类纯茶', 'Plain oolong or jasmine']],
    skip: [['奶盖、黑糖波波、全糖生椰，450 到 650 千卡', 'Cheese foam, brown-sugar pearls: 450 to 650 kcal'], ['风味糖浆，一泵约 25 千卡', 'Flavoured syrup, about 25 kcal a pump']],
    say: ['不另加糖，去奶盖。', 'No added sugar, no foam.'],
    plate: { name: ['无糖拿铁或轻乳茶', 'Unsweetened latte'], calories: 135, protein: 7, carbs: 16, fat: 4, fiber: 0 },
  },
  {
    id: 'fastfood',
    title: ['汉堡快餐', 'Burgers'],
    order: [['板烧鸡腿堡去酱，395 千卡左右', 'Grilled chicken burger, no sauce, about 395 kcal'], ['烤鸡腿堡去酱', 'Roast chicken burger, no sauce'], ['全麦潜艇堡配火鸡或烤鸡', 'Wholegrain sub with turkey or chicken'], ['零度可乐、美式、玉米杯', 'Diet cola, americano, corn cup']],
    skip: [['薯条、炸翅加可乐的套餐，能到 1,100 千卡', 'Fries, wings and cola: about 1,100 kcal'], ['蛋黄酱、千岛酱、蜂蜜芥末', 'Mayo, thousand island, honey mustard']],
    say: ['不要沙拉酱，饮料换零度。', 'No mayo, and a diet drink.'],
    plate: { name: ['去酱鸡腿堡加无糖饮料', 'Chicken burger, diet drink'], calories: 405, protein: 28, carbs: 45, fat: 12, fiber: 3 },
  },
  {
    id: 'bbq',
    title: ['烧烤', 'Barbecue'],
    order: [['瘦牛肉串、鸡脆骨、烤虾、烤生蚝', 'Lean beef, chicken, prawns, oysters'], ['拍黄瓜、毛豆', 'Cucumber salad, edamame']],
    skip: [['五花肉、鸡皮、烤面包片，刷油多', 'Pork belly, chicken skin and bread brushed with oil'], ['啤酒，一瓶 215 千卡左右', 'Beer, about 215 kcal a bottle']],
    say: ['少刷油，少放盐。', 'Go easy on the oil and salt.'],
    plate: { name: ['瘦肉海鲜烧烤', 'Lean barbecue'], calories: 520, protein: 46, carbs: 24, fat: 25, fiber: 4 },
  },
  {
    id: 'cvs',
    title: ['便利店', 'Corner shop'],
    order: [['即食鸡胸肉，或两颗卤蛋', 'Ready chicken breast or two eggs'], ['关东煮的萝卜、海带、魔芋', 'Oden radish, kelp, konjac'], ['饭团、烤红薯或玉米选一个', 'One rice ball, sweet potato or corn'], ['无糖酸奶、牛奶或无糖茶', 'Plain yogurt, milk or unsweetened tea']],
    skip: [['芝士肉松三明治、奶油吐司', 'Cheese-floss sandwich, cream toast'], ['炸鸡排便当', 'Fried chicken bento']],
    say: ['一样肉蛋，一样主食，一样菜。', 'One protein, one starch, one veg.'],
    plate: { name: ['便利店拼一顿', 'Corner-shop meal'], calories: 430, protein: 35, carbs: 46, fat: 11, fiber: 5 },
  },
  {
    id: 'stirfry',
    title: ['炒菜、聚餐', 'Stir-fry'],
    order: [['清蒸鱼、白灼菜心、小炒牛肉', 'Steamed fish, blanched greens, stir-fried beef'], ['凉拌木耳、拍黄瓜', 'Wood-ear salad, cucumber'], ['米饭半碗', 'Half a bowl of rice']],
    skip: [['水煮肉片、干锅、糖醋排骨、地三鲜', 'Dishes swimming in oil or sugar']],
    say: ['青菜少油。油多的菜，在清汤里涮一下再吃。', 'Greens with less oil, please.'],
    plate: { name: ['下馆子，少油', 'Restaurant meal, less oil'], calories: 560, protein: 38, carbs: 54, fat: 20, fiber: 6 },
  },
  {
    id: 'cantonese',
    title: ['烧腊、茶餐厅', 'Cantonese'],
    order: [['白切鸡或豉油鸡，去皮', 'White-cut or soy chicken, no skin'], ['白灼青菜', 'Blanched greens'], ['鲜虾云吞面，汤少喝', 'Wonton noodles, leave the soup']],
    skip: [['烧鹅、肥叉烧、干炒牛河', 'Roast goose, fatty char siu, fried ho fun'], ['全糖冻柠茶', 'Full-sugar lemon tea']],
    say: ['去皮，少饭，汁另外放。', 'No skin, less rice, sauce on the side.'],
    plate: { name: ['去皮白切鸡饭', 'Chicken rice, no skin'], calories: 490, protein: 40, carbs: 50, fat: 13, fiber: 4 },
  },
];

export function DiningOutGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  const date = useHealthStore((s) => s.selectedDate);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const [id, setId] = useState(PLACES[0].id);
  const [meal, setMeal] = useState<MealType>('dinner');
  const place = PLACES.find((p) => p.id === id) ?? PLACES[0];
  const t = (p: Pair) => tr(locale, p[0], p[1]);

  return (
    <Modal open={open} onClose={onClose} title={tr(locale, '外食怎么点', 'Eating out')} maxWidth="max-w-xl">
      <div className="flex flex-wrap gap-1.5">
        {PLACES.map((p) => (
          <button key={p.id} type="button" aria-pressed={p.id === id} onClick={() => setId(p.id)} className={cn('cursor-pointer rounded-full px-3.5 py-1.5 text-sm transition', p.id === id ? 'bg-ink font-medium text-canvas' : 'bg-ink/8 text-ink-2 hover:text-ink')}>
            {t(p.title)}
          </button>
        ))}
      </div>

      <figure className="mt-6">
        <figcaption className="text-xs text-ink-2">{tr(locale, '点单时这样说', 'Say this')}</figcaption>
        <blockquote className="mt-1 font-display text-[26px] leading-snug text-ink">{tr(locale, `“${place.say[0]}”`, `“${place.say[1]}”`)}</blockquote>
      </figure>

      <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
        {([[tr(locale, '多点这些', 'Go for'), place.order, 'bg-leaf'], [tr(locale, '这些少点', 'Go easy on'), place.skip, 'bg-brine']] as const).map(([title, list, dot]) => (
          <section key={title}>
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-ink-2">
              {list.map((x) => (
                <li key={x[0]} className="flex gap-2.5">
                  <span className={cn('mt-2 h-1.5 w-1.5 shrink-0 rounded-full', dot)} />
                  {t(x)}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm text-ink-2">
          {tr(locale, `这样点一顿，大约 ${place.plate.calories} 千卡，蛋白质 ${place.plate.protein} 克`, `Ordered this way: about ${place.plate.calories} kcal, ${place.plate.protein} g protein`)}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label={tr(locale, '记到哪一餐', 'Which meal')}
            value={meal}
            onChange={setMeal}
            options={(['lunch', 'dinner', 'snack'] as const).map((m) => ({ id: m as MealType, label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en) }))}
          />
          <Button
            size="sm"
            onClick={() => {
              const { name, ...macros } = place.plate;
              addFoodLog({ date, mealType: meal, grams: 400, servingLabel: tr(locale, '估算一份', 'estimate'), name: t(name), ...macros });
              onClose();
            }}
          >
            {tr(locale, '记上', 'Log it')}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
