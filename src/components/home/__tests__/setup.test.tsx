import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toLocalIsoDate } from '@/lib/date';
import { useHealthStore } from '@/store/useHealthStore';
import type { EggInTheMaking } from '@/components/stage/Stage';
import { Setup } from '../Setup';

const store = () => useHealthStore.getState();
const set = (name: RegExp, value: string) => {
  const field = screen.getByRole('textbox', { name });
  for (let i = 1; i <= value.length; i++) fireEvent.change(field, { target: { value: value.slice(0, i) } });
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const next = () => press('下一步');
const title = () => screen.getByRole('heading').textContent;

describe('starting over', () => {
  afterEach(cleanup);
  it('begins with what is known about them, and keeps their name', () => {
    store().resetToFreshProfile({ name: '小满', gender: 'male', age: 41, heightCm: 178, startWeightKg: 90, targetWeightKg: 80, activityLevel: 'active' });
    store().addWeightLog({ date: toLocalIsoDate(), weightKg: 84.3 });
    render(<Setup onMaking={() => {}} onLean={() => {}} />);
    expect(screen.getByRole('button', { name: '男' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('textbox', { name: /身高/ })).toHaveValue('178');
    expect(screen.getByRole('textbox', { name: /年龄/ })).toHaveValue('41');
    next();
    expect(screen.getByRole('textbox', { name: /体重/ })).toHaveValue('84.3');
    next();
    next();
    expect(screen.getByRole('button', { name: /高度活跃/ })).toHaveAttribute('aria-pressed', 'true');
    next();
    press('开始');
    expect(store().profile).toMatchObject({ name: '小满', gender: 'male', age: 41, heightCm: 178, startWeightKg: 84.3 });
  });
});

describe('the first minute', () => {
  const shown = vi.fn<(m: EggInTheMaking | null) => void>();
  beforeEach(() => {
    store().loadDemoData();
    store().setOnboardingOpen(true);
    shown.mockClear();
    render(<Setup onMaking={shown} onLean={() => {}} />);
  });
  afterEach(cleanup);
  const egg = () => shown.mock.lastCall![0]!;

  it('asks one thing at a time and starts with the answers', () => {
    expect(title()).toBe('先认识一下你');
    press('女');
    set(/身高/, '165');
    set(/年龄/, '31');
    next();
    expect(title()).toBe('现在多重？');
    set(/体重/, '68');
    next();
    expect(title()).toBe('想到多少？');
    // A first stretch is there already, and anything else can be put in its place
    expect(screen.getByRole('textbox', { name: /目标/ })).toHaveValue('62.5');
    set(/目标/, '60');
    expect(screen.getByText('比现在轻 8.0 kg')).toBeInTheDocument();
    next();
    expect(title()).toBe('平时动得多吗？');
    press(/中度活跃/);
    expect(title()!.replace(/\u00a0/g, ' ')).toMatch(/^\d{4} 年 \d+ 月[上中下]旬到 60\.0 kg$/);
    expect(document.body.textContent).toContain('大约 16 周');
    press('开始');
    expect(store().profile).toMatchObject({
      name: '我', gender: 'female', age: 31, heightCm: 165, startWeightKg: 68, targetWeightKg: 60, activityLevel: 'moderate', weeklyRateKg: -0.5, goalMode: 'lose',
    });
    expect(store().onboardingOpen).toBe(false);
    expect(store().foodLogs).toEqual([]);
    expect(store().weightLogs).toHaveLength(1);
  });

  it('shows what each answer does to the egg', () => {
    expect(egg().say.kcal).toBeNull();
    const start = egg().level;
    next();
    expect(egg().say).toMatchObject({ zh: '躺着也要烧' });
    const light = egg().say.kcal!;
    set(/体重/, '90');
    expect(egg().say.kcal!).toBeGreaterThan(light);
    next();
    expect(egg().say).toMatchObject({ zh: '每天吃' });
    next();
    const before = egg().say.kcal!;
    press(/高度活跃/);
    expect(egg().say.kcal!).toBeGreaterThan(before);
    expect(egg().level).toBe(1);
    expect(start).toBeLessThan(0.3);
    // The number in the yolk is the one they get
    press(/慢慢来/);
    const promised = egg().say.kcal;
    press('开始');
    expect(store().profile.weeklyRateKg).toBe(-0.35);
    expect(document.body.textContent).toContain(`${promised!.toLocaleString()} 千卡`);
  });

  it('never plans a deficit for someone who is still growing', () => {
    set(/年龄/, '16');
    expect(screen.getByText(/还在长身体/)).toBeInTheDocument();
    next();
    next();
    expect(title()).toBe('平时动得多吗？');
    press(/轻度活跃/);
    expect(screen.queryByRole('button', { name: /每周/ })).toBeNull();
    press('开始');
    expect(store().profile).toMatchObject({ age: 16, weeklyRateKg: 0, goalMode: 'maintain' });
  });

  it('goes up for a goal above, and holds one that is the same', () => {
    next();
    set(/体重/, '55');
    next();
    set(/目标/, '59');
    expect(screen.getByText('比现在重 4.0 kg')).toBeInTheDocument();
    next();
    press(/轻度活跃/);
    press(/快一点/);
    press('开始');
    expect(store().profile).toMatchObject({ startWeightKg: 55, targetWeightKg: 59, weeklyRateKg: 0.25, goalMode: 'gain' });
  });

  it('says so when a goal is below what is healthy', () => {
    set(/身高/, '165');
    next();
    set(/体重/, '56');
    next();
    expect(screen.queryByText(/就偏瘦了/)).toBeNull();
    set(/目标/, '48');
    expect(screen.getByText(/低于 50.4 kg 就偏瘦了/)).toBeInTheDocument();
  });

  it('goes back without forgetting, and can be left without changing anything', () => {
    const name = store().profile.name;
    set(/身高/, '181');
    next();
    press('上一步');
    expect(screen.getByRole('textbox', { name: /身高/ })).toHaveValue('181');
    press('先不填了');
    expect(store().onboardingOpen).toBe(false);
    expect(store().profile.name).toBe(name);
    expect(store().foodLogs.length).toBeGreaterThan(50);
  });

  it('waits for the end of a number that is not in range yet', () => {
    set(/年龄/, '1');
    expect(screen.getByRole('textbox', { name: /年龄/ })).toHaveValue('1');
    fireEvent.blur(screen.getByRole('textbox', { name: /年龄/ }));
    expect(screen.getByRole('textbox', { name: /年龄/ })).toHaveValue('30');
  });

  it('keeps to the unit they weigh in', () => {
    next();
    press('斤');
    set(/体重/, '130');
    next();
    expect(screen.getByText(/比现在轻 .* 斤/)).toBeInTheDocument();
    next();
    press(/轻度活跃/);
    press('开始');
    expect(store().profile.startWeightKg).toBeCloseTo(65, 5);
    cleanup();
    store().setWeightUnit('kg');
  });
});
