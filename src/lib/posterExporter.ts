export interface SharePosterData {
  userName: string;
  dateRangeLabel: string;
  currentStreak: number;
  completionRate30d: number;
  totalLostKg: number;
  currentWeightKg: number;
  weeklyTrendDeltaKg: number;
  avgKcal: number;
  avgProtein: number;
  workoutsThisWeek: number;
  unlockedBadges: number;
  totalBadges: number;
  trendPoints: number[];
}

export interface PosterOptions {
  theme: 'dark' | 'light';
  hideAbsoluteWeight: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders a crisp 960x1200 high-DPI visual achievement poster and returns its PNG data URL.
 */
export function renderWeeklySharePosterDataUrl(
  data: SharePosterData,
  options: PosterOptions = { theme: 'dark', hideAbsoluteWeight: true },
): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isDark = options.theme === 'dark';

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 960, 1200);
  if (isDark) {
    bg.addColorStop(0, '#070b11');
    bg.addColorStop(0.5, '#0d1520');
    bg.addColorStop(1, '#081219');
  } else {
    bg.addColorStop(0, '#ecfdf5');
    bg.addColorStop(0.5, '#f8fafc');
    bg.addColorStop(1, '#ecfeff');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 960, 1200);

  // Ambient glows
  const glow1 = ctx.createRadialGradient(180, 160, 20, 180, 160, 420);
  glow1.addColorStop(0, isDark ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.16)');
  glow1.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, 960, 700);

  const glow2 = ctx.createRadialGradient(800, 980, 20, 800, 980, 420);
  glow2.addColorStop(0, isDark ? 'rgba(6, 182, 212, 0.2)' : 'rgba(6, 182, 212, 0.14)');
  glow2.addColorStop(1, 'rgba(6, 182, 212, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(200, 500, 760, 700);

  // Outer card frame
  drawRoundedRect(ctx, 48, 48, 864, 1104, 40);
  ctx.fillStyle = isDark ? 'rgba(16, 22, 32, 0.86)' : 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.09)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const textPrimary = isDark ? '#f8fafc' : '#0f172a';
  const textSecondary = isDark ? '#94a3b8' : '#475569';
  const surfaceCard = isDark ? 'rgba(21, 29, 42, 0.92)' : '#f8fafc';
  const borderCard = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)';

  // Brand header
  drawRoundedRect(ctx, 92, 96, 60, 60, 16);
  const brandGrad = ctx.createLinearGradient(92, 96, 152, 156);
  brandGrad.addColorStop(0, '#10b981');
  brandGrad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = brandGrad;
  ctx.fill();

  ctx.strokeStyle = '#070b11';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(104, 128);
  ctx.lineTo(114, 128);
  ctx.lineTo(120, 113);
  ctx.lineTo(128, 141);
  ctx.lineTo(134, 124);
  ctx.lineTo(142, 124);
  ctx.stroke();

  ctx.fillStyle = textPrimary;
  ctx.font = '700 32px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('LeanPulse 轻律', 172, 126);

  ctx.fillStyle = textSecondary;
  ctx.font = '500 20px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(`${data.userName} 的科学减脂周报 · ${data.dateRangeLabel}`, 172, 156);

  // Hero Streak + Total Lost Banner
  drawRoundedRect(ctx, 92, 198, 776, 240, 28);
  const heroGrad = ctx.createLinearGradient(92, 198, 868, 438);
  heroGrad.addColorStop(0, isDark ? 'rgba(16, 185, 129, 0.18)' : 'rgba(16, 185, 129, 0.14)');
  heroGrad.addColorStop(1, isDark ? 'rgba(6, 182, 212, 0.08)' : 'rgba(6, 182, 212, 0.08)');
  ctx.fillStyle = heroGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isDark ? '#6ee7b7' : '#047857';
  ctx.font = '600 22px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('累计 EMA 趋势减重', 136, 256);

  ctx.fillStyle = textPrimary;
  ctx.font = '800 86px Inter, "PingFang SC", sans-serif';
  const lossStr =
    data.totalLostKg >= 0
      ? `-${data.totalLostKg.toFixed(1)}`
      : `+${Math.abs(data.totalLostKg).toFixed(1)}`;
  ctx.fillText(`${lossStr} kg`, 136, 352);

  if (!options.hideAbsoluteWeight) {
    ctx.fillStyle = isDark ? '#38bdf8' : '#0284c7';
    ctx.font = '600 24px Inter, "PingFang SC", sans-serif';
    ctx.fillText(`当前趋势 ${data.currentWeightKg.toFixed(1)} kg`, 560, 344);
  } else {
    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.font = '500 18px Inter, "PingFang SC", sans-serif';
    ctx.fillText('已开启隐私保护 · 隐藏具体体重', 540, 254);
  }

  ctx.fillStyle = isDark ? '#cbd5e1' : '#334155';
  ctx.font = '500 22px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
  const weekDeltaStr = `${data.weeklyTrendDeltaKg > 0 ? '+' : ''}${data.weeklyTrendDeltaKg.toFixed(2)} kg`;
  ctx.fillText(`近 7 日平滑变化 ${weekDeltaStr}  ·  连续坚持 ${data.currentStreak} 天`, 136, 404);

  // Mini EMA Curve Canvas Section
  drawRoundedRect(ctx, 92, 470, 776, 250, 28);
  ctx.fillStyle = surfaceCard;
  ctx.fill();
  ctx.strokeStyle = borderCard;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = textPrimary;
  ctx.font = '700 24px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('近期 EMA 平滑体重下降曲线', 132, 520);

  if (data.trendPoints.length >= 2) {
    const pts = data.trendPoints.slice(-24);
    const min = Math.min(...pts) - 0.3;
    const max = Math.max(...pts) + 0.3;
    const span = Math.max(0.5, max - min);
    const x0 = 132;
    const y0 = 550;
    const w = 696;
    const h = 130;

    ctx.beginPath();
    pts.forEach((v, idx) => {
      const px = x0 + (idx / (pts.length - 1)) * w;
      const py = y0 + ((max - v) / span) * h;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.lineTo(x0 + w, y0 + h);
    ctx.lineTo(x0, y0 + h);
    ctx.closePath();
    const areaGrad = ctx.createLinearGradient(0, y0, 0, y0 + h);
    areaGrad.addColorStop(0, 'rgba(6, 182, 212, 0.32)');
    areaGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
    ctx.fillStyle = areaGrad;
    ctx.fill();

    ctx.beginPath();
    pts.forEach((v, idx) => {
      const px = x0 + (idx / (pts.length - 1)) * w;
      const py = y0 + ((max - v) / span) * h;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = isDark ? '#22d3ee' : '#0891b2';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // 4-Metric KPI Grid
  const metrics = [
    { label: '日均热量摄入', value: `${data.avgKcal} kcal`, accent: isDark ? '#10b981' : '#059669' },
    { label: '日均蛋白质', value: `${data.avgProtein} g`, accent: isDark ? '#06b6d4' : '#0891b2' },
    { label: '本周有效训练', value: `${data.workoutsThisWeek} 次`, accent: isDark ? '#f59e0b' : '#d97706' },
    { label: '30 日坚持达成率', value: `${data.completionRate30d}%`, accent: isDark ? '#a78bfa' : '#7c3aed' },
  ];

  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 92 + col * 400;
    const y = 752 + row * 144;

    drawRoundedRect(ctx, x, y, 376, 124, 24);
    ctx.fillStyle = surfaceCard;
    ctx.fill();
    ctx.strokeStyle = borderCard;
    ctx.stroke();

    ctx.fillStyle = textSecondary;
    ctx.font = '500 20px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(m.label, x + 28, y + 44);

    ctx.fillStyle = m.accent;
    ctx.font = '800 40px Inter, "PingFang SC", sans-serif';
    ctx.fillText(m.value, x + 28, y + 98);
  });

  // Footer slogan
  ctx.fillStyle = textSecondary;
  ctx.font = '500 20px Inter, "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    `已点亮 ${data.unlockedBadges}/${data.totalBadges} 枚减脂里程碑 · 不焦虑不节食，长期主义必胜`,
    92,
    1098,
  );
  ctx.fillStyle = isDark ? '#34d399' : '#059669';
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('LeanPulse · github.com/clm031102-source/leanpulse', 92, 1130);

  return canvas.toDataURL('image/png');
}

export function exportWeeklySharePosterPng(
  data: SharePosterData,
  options: PosterOptions = { theme: 'dark', hideAbsoluteWeight: true },
): boolean {
  const url = renderWeeklySharePosterDataUrl(data, options);
  if (!url) return false;
  const a = document.createElement('a');
  a.href = url;
  a.download = `leanpulse-weekly-poster-${data.dateRangeLabel}.png`;
  a.click();
  return true;
}
