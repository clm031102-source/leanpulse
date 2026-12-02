import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Camera,
  Droplets,
  Flame,
  LayoutDashboard,
  Moon,
  Scale,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Timer,
  Utensils,
} from 'lucide-react';
import { useHealthStore } from '@/store/useHealthStore';

export function CommandPalette() {
  const open = useHealthStore((s) => s.commandPaletteOpen);
  const setOpen = useHealthStore((s) => s.setCommandPaletteOpen);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setAiScreenshotOpen = useHealthStore((s) => s.setAiScreenshotOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const addWater = useHealthStore((s) => s.addWater);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);
  const theme = useHealthStore((s) => s.preferences.theme);
  const fastingSessions = useHealthStore((s) => s.fastingSessions);
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);

  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(!open);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const activeFast = fastingSessions.find((f) => f.endAt === null);

  const actions = useMemo(
    () => [
      {
        id: 'ai-assistant-tab',
        label: '打开 · AI 减脂智能助手（多图识图 + 私人问答）',
        hint: '一次连发 1~9 张图自动标号，也支持随时问减脂与配餐',
        icon: Camera,
        run: () => setActiveTab('ai'),
      },
      {
        id: 'ai-screenshot',
        label: '快速单图弹窗识图 (DeepSeek Vision)',
        hint: '单张截图快捷入账弹窗',
        icon: Camera,
        run: () => setAiScreenshotOpen(true),
      },
      {
        id: 'iphone-install',
        label: '安装到我的苹果 iPhone 手机',
        hint: '30 秒变身全屏原生桌面 App + Capacitor Xcode 方案',
        icon: Smartphone,
        run: () => setIphoneGuideOpen(true),
      },
      {
        id: 'log-food',
        label: '快速记录一餐饮食',
        hint: '打开食物库并添加到今日',
        icon: Utensils,
        run: () => setQuickFoodMeal('lunch'),
      },
      {
        id: 'log-weight',
        label: '记录晨起体重 / 体脂',
        hint: '自动更新 EMA 平滑趋势',
        icon: Scale,
        run: () => setQuickWeighOpen(true),
      },
      {
        id: 'add-water-350',
        label: '快速饮水 +350 ml',
        hint: '一杯温水立即入账',
        icon: Droplets,
        run: () => addWater(selectedDate, 350),
      },
      {
        id: 'toggle-fast',
        label: activeFast ? '结束当前轻断食计时' : '开启新一轮 16:8 轻断食',
        hint: '轻断食代谢阶段追踪',
        icon: Timer,
        run: () => (activeFast ? stopFasting() : startFasting()),
      },
      {
        id: 'nav-dashboard',
        label: '切换到 · 今日仪表盘',
        hint: '核心热量环、宏量与今日节奏',
        icon: LayoutDashboard,
        run: () => setActiveTab('dashboard'),
      },
      {
        id: 'nav-diary',
        label: '切换到 · 饮食与运动日志',
        hint: '食物搜索、套餐模板、运动 MET 计算',
        icon: Activity,
        run: () => setActiveTab('diary'),
      },
      {
        id: 'nav-trends',
        label: '切换到 · 数据可视化与自适应 TDEE',
        hint: '体重平滑曲线、周度校准、围度与睡眠关联',
        icon: BarChart3,
        run: () => setActiveTab('trends'),
      },
      {
        id: 'nav-habits',
        label: '切换到 · 坚持打卡与热力图',
        hint: '16周热力矩阵、豁免盾、成就徽章与周报',
        icon: Flame,
        run: () => setActiveTab('habits'),
      },
      {
        id: 'nav-plan',
        label: '切换到 · 科学方案与碳循环',
        hint: 'BMR公式拆解、碳循环排班、备份导入导出',
        icon: SlidersHorizontal,
        run: () => setActiveTab('plan'),
      },
      {
        id: 'toggle-theme',
        label: theme === 'dark' ? '切换为浅色瓷白模式' : '切换为深色曜石模式',
        hint: '护眼双主题实时切换',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => toggleTheme(),
      },
    ],
    [
      activeFast,
      addWater,
      selectedDate,
      setActiveTab,
      setAiScreenshotOpen,
      setIphoneGuideOpen,
      setQuickFoodMeal,
      setQuickWeighOpen,
      startFasting,
      stopFasting,
      theme,
      toggleTheme,
    ],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q),
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/65 px-4 pt-20 backdrop-blur-sm"
      onClick={() => setOpen(false)}
    >
      <div
        className="lp-card w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <Search className="h-4 w-4 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索快捷指令：记饮食、记体重、+饮水、切换页面..."
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="rounded-md border border-[var(--border-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              没有匹配的快捷指令
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    item.run();
                    setQuery('');
                    setOpen(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-emerald-500/10"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-500">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[var(--text-primary)]">
                      {item.label}
                    </div>
                    <div className="truncate text-xs text-[var(--text-muted)]">{item.hint}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
