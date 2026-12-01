import { useState } from 'react';
import { CheckCircle2, Plus, ShieldAlert, UtensilsCrossed } from 'lucide-react';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';
import { Badge, Button, Modal } from '@/components/ui/Primitives';

interface DiningScenario {
  id: string;
  emoji: string;
  title: string;
  tagline: string;
  greenOrder: string[];
  redTraps: string[];
  orderScript: string;
  quickEstimate: {
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber: number;
  };
}

const DINING_SCENARIOS: DiningScenario[] = [
  {
    id: 'hotpot',
    emoji: '🍲',
    title: '火锅聚餐',
    tagline: '选对锅底与蘸料，火锅其实是顶级高蛋白减脂餐',
    greenOrder: ['番茄/清汤/菌汤锅底', '鲜切吊龙/匙柄/虾滑/毛肚/鸭血', '魔芋丝 + 菌菇 + 绿叶菜', '小米辣+蒜泥+醋+少许生抽蘸料'],
    redTraps: ['牛油麻辣全红锅 + 麻酱油碟（单碟高达 300+ kcal）', '响铃卷、油豆皮、宽粉、午餐肉吸油大户'],
    orderScript: '「老板要鸳鸯锅（清汤/番茄），蘸料多放醋和小米辣不放香油！」',
    quickEstimate: { name: '减脂版清汤火锅聚餐', calories: 580, protein: 58, carbs: 26, fat: 24, fiber: 8 },
  },
  {
    id: 'malatang',
    emoji: '🌶️',
    title: '麻辣烫 / 冒菜',
    tagline: '避开麻酱与吸油豆制品，一碗吃撑仅 450 kcal',
    greenOrder: ['番茄汤/骨汤（不喝汤）', '2 份蛋白（牛肉卷/虾仁/鸡蛋/巴沙鱼）', '3 份绿叶菜 + 菌菇', '主食选魔芋丝或少量玉米/红薯粉'],
    redTraps: ['两勺芝麻酱 + 红油拌汁', '油面筋、兰花干、鱼豆腐、撒尿牛丸'],
    orderScript: '「清汤/番茄底，麻酱单独放或只要半勺，不加红油！」',
    quickEstimate: { name: '减脂优选清汤麻辣烫', calories: 450, protein: 36, carbs: 42, fat: 14, fiber: 9 },
  },
  {
    id: 'cafe',
    emoji: '☕',
    title: '咖啡与奶茶店',
    tagline: '换掉糖浆和奶油顶，天天喝也不妨碍掉秤',
    greenOrder: ['冰美式 / 冷萃（~12 kcal）', '脱脂/低脂不另加糖拿铁（~115 kcal）', '霸王茶姬/茶颜轻乳茶不另加糖（~155 kcal）', '纯茶底（乌龙/茉莉/柠檬水去糖）'],
    redTraps: ['芝士奶盖、黑糖波波、椰乳全糖（单杯 450–650 kcal）', '风味糖浆泵数（1 泵糖浆 ≈ 25 kcal）'],
    orderScript: '「换脱脂奶/不另加糖/去奶盖去小料！」',
    quickEstimate: { name: '无糖脱脂拿铁 / 轻乳茶', calories: 135, protein: 7, carbs: 16, fat: 4, fiber: 0 },
  },
  {
    id: 'fastfood',
    emoji: '🍔',
    title: '麦当劳 / 肯德基 / 赛百味',
    tagline: '快餐也有高蛋白宝藏单品，记住“去酱换饮料”',
    greenOrder: ['麦当劳板烧鸡腿堡去酱（~395 kcal, P 27g）', '肯德基新奥尔良烤鸡腿堡去酱', '赛百味 6 寸全麦火鸡/香烤鸡排（油醋汁/黄芥末）', '配饮换零度可乐 / 冰美式 / 玉米杯'],
    redTraps: ['中薯条 + 炸鸡翅 + 全糖可乐套餐（直接破 1,100 kcal）', '蛋黄酱、千岛酱、蜂蜜芥末酱'],
    orderScript: '「汉堡不要沙拉酱，饮料换零度可乐或美式！」',
    quickEstimate: { name: '去酱板烧鸡腿堡 + 无糖饮品', calories: 405, protein: 28, carbs: 45, fat: 12, fiber: 3 },
  },
  {
    id: 'bbq',
    emoji: '🍢',
    title: '夜宵烧烤撸串',
    tagline: '挑瘦肉与海鲜，避开刷油主食，聚会照样开心',
    greenOrder: ['瘦牛肉串、鸡胸/鸡脆骨、烤大虾、烤生蚝（少蒜蓉油）', '拍黄瓜、盐水毛豆、烤茄子去油'],
    redTraps: ['烤五花肉、烤鸡皮、烤面包片/烤馒头（疯狂刷油）', '啤酒 3 瓶起（每瓶 500ml ≈ 215 kcal）'],
    orderScript: '「老板少刷油少撒孜然盐，配无糖苏打水或大麦茶！」',
    quickEstimate: { name: '瘦肉海鲜轻油烧烤夜宵', calories: 520, protein: 46, carbs: 24, fat: 25, fiber: 4 },
  },
  {
    id: 'cvs',
    emoji: '🏪',
    title: '7-11 / 全家 / 罗森便利店',
    tagline: '通勤赶时间？30 秒拼出 450 kcal 高蛋白减脂套餐',
    greenOrder: ['即食鸡胸肉 / 卤蛋 2 颗 / 关东煮萝卜海带魔芋', '金枪鱼三角饭团 / 烤红薯 / 玉米', '无糖希腊酸奶 / 脱脂鲜奶 / 无糖乌龙茶'],
    redTraps: ['芝士肉松三明治、奶油吐司、炸鸡排便当'],
    orderScript: '「1 份即食蛋白 + 1 份低GI主食 + 1 盒小番茄/蔬菜沙拉！」',
    quickEstimate: { name: '便利店高蛋白速配餐', calories: 430, protein: 35, carbs: 46, fat: 11, fiber: 5 },
  },
  {
    id: 'stirfry',
    emoji: '🥢',
    title: '川湘菜 / 商务聚餐炒菜',
    tagline: '一碗清水涮油 + 优先选蒸/白灼/凉拌菜',
    greenOrder: ['清蒸鱼、白灼菜心、蒜蓉粉丝虾、小炒瘦黄牛肉', '凉拌木耳/手拍黄瓜，米饭控制在半碗'],
    redTraps: ['水煮肉片、干锅花菜、糖醋排骨、地三鲜（过油炸蔬菜）'],
    orderScript: '「清炒时蔬少油，重油菜用热茶/清汤轻涮一下再吃，立减 150 kcal！」',
    quickEstimate: { name: '中式下馆子控油搭配餐', calories: 560, protein: 38, carbs: 54, fat: 20, fiber: 6 },
  },
  {
    id: 'cantonese',
    emoji: '🍱',
    title: '广式茶餐厅 / 烧腊饭',
    tagline: '去皮 + 淋汁单放，广式餐是打工人减脂福音',
    greenOrder: ['白切鸡/豉油鸡（去鸡皮）+ 白灼油菜', '鲜虾云吞面（少喝碱水汤） / 艇仔粥配青菜', '米饭减半，姜蓉和卤汁另装'],
    redTraps: ['脆皮烧鹅/肥叉烧、干炒牛河（极高油碳）、冻柠茶走冰全糖'],
    orderScript: '「鸡肉去皮、少饭多菜、姜葱汁另上，冻柠茶走甜！」',
    quickEstimate: { name: '广式去皮白切鸡饭(少饭)', calories: 490, protein: 40, carbs: 50, fat: 13, fiber: 4 },
  },
];

export function DiningOutGuideModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const [activeId, setActiveId] = useState(DINING_SCENARIOS[0].id);
  const [mealType, setMealType] = useState<MealType>('dinner');

  const active = DINING_SCENARIOS.find((s) => s.id === activeId) ?? DINING_SCENARIOS[0];

  const handleQuickLog = () => {
    addFoodLog({
      date: selectedDate,
      mealType,
      grams: 400,
      servingLabel: '1人份外食估算',
      ...active.quickEstimate,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="外食避坑红黑榜 & 点单口令"
      subtitle="聚餐、外卖、便利店不破戒 · 吃得开心照样稳稳掉秤"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Scenario Pills */}
        <div className="flex flex-wrap gap-1.5">
          {DINING_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setActiveId(sc.id)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                active.id === sc.id
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{sc.emoji}</span>
              <span>{sc.title}</span>
            </button>
          ))}
        </div>

        {/* Active Scenario Card */}
        <div className="lp-surface-2 space-y-3.5 rounded-2xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xl">{active.emoji}</span>
              <div>
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{active.title}</h3>
                <p className="text-xs text-[var(--text-secondary)]">{active.tagline}</p>
              </div>
            </div>
            <Badge tone="emerald">
              估算 {active.quickEstimate.calories} kcal · P {active.quickEstimate.protein}g
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                <CheckCircle2 className="h-3.5 w-3.5" />
                绿灯放心点
              </div>
              <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                {active.greenOrder.map((g, i) => (
                  <li key={i}>• {g}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-orange-500/25 bg-orange-500/8 p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-orange-400">
                <ShieldAlert className="h-3.5 w-3.5" />
                热量隐形雷区
              </div>
              <ul className="space-y-1 text-xs text-[var(--text-primary)]">
                {active.redTraps.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/8 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
            <span className="font-bold text-cyan-500">点单口令：</span>
            {active.orderScript}
          </div>
        </div>

        {/* One-Click Log Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-center gap-1.5 text-xs">
            <UtensilsCrossed className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span className="text-[var(--text-muted)]">记入餐次：</span>
            {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMealType(m)}
                className={`cursor-pointer rounded-lg px-2 py-1 text-xs font-medium ${
                  mealType === m
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-500/12 text-[var(--text-secondary)]'
                }`}
              >
                {m === 'breakfast' ? '早' : m === 'lunch' ? '午' : m === 'dinner' ? '晚' : '加'}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={handleQuickLog}>
            <Plus className="h-3.5 w-3.5" />
            直接记一餐估算 ({active.quickEstimate.calories} kcal)
          </Button>
        </div>
      </div>
    </Modal>
  );
}
