import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mergeHealthStates } from '@/lib/cloudSync';
import { type AiChatMessage, type HealthContextSnapshot } from '@/lib/aiCoachChat';
import type { ExtractedFoodDraft } from '@/lib/aiScreenshotImport';
import { answerCoachMessage, useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';

const state = useHealthStore.getState;
const day = '2026-12-21';
const now = Date.parse('2026-12-21T12:30:32+08:00');
const yesterday = '2026-12-20';
const food = {
  name: '面', grams: 200, servingLabel: '200g', calories: 300, protein: 10,
  carbs: 55, fat: 4, fiber: 1, mealType: 'lunch' as const,
};
const ctx: HealthContextSnapshot = {
  dateIso: day, userName: 'Test', currentWeightKg: 75, targetWeightKg: 70, targetCalories: 2100,
  consumedCalories: 0, remainingCalories: 2100, targetProteinG: 120, consumedProteinG: 0,
  remainingProteinG: 120, waterMl: 0, waterTargetMl: 2000, steps: 0, weeklyTrendDeltaKg: 0,
};
const config = {
  providerId: 'custom' as const, apiKey: 'mock', model: 'test', baseUrl: 'https://example.test',
};
let sequence = 0;
const send = (text: string, extra: Partial<AiChatMessage> = {}) =>
  answerCoachMessage({ id: String(++sequence), role: 'user', timestamp: Date.now(), text, ...extra }, config, ctx);

function reply(foods: ExtractedFoodDraft[] = [food]) {
  return new Response(JSON.stringify({
    choices: [{ message: { content: '识别完成\n```leanpulse-actions\n' +
      JSON.stringify({ foods, steps: 5000 }) + '\n```' } }],
  }));
}

describe('chat meal logging', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    vi.stubGlobal('fetch', vi.fn(async () => reply()));
    useCoachChat.setState({ messages: [], sending: false });
    state().resetToFreshProfile({ name: 'Test' });
    state().startFasting(16);
    state().adjustFastingStart(15);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('logs an entire local meal without an API call, and undo restores the running fast across sync', async () => {
    await send('我吃了两个鸡蛋，喝了 250ml 牛奶');
    expect(fetch).not.toHaveBeenCalled();
    expect(state().foodLogs.map((f) => f.grams)).toEqual([110, 250]);
    expect(state().fastingSessions[0].endAt).toBe(Date.parse('2026-12-21T12:30:00+08:00'));
    const remote = state().getHealthDataSnapshot();
    state().toast?.undo?.();
    expect(state().foodLogs).toHaveLength(0);
    expect(state().fastingSessions[0].endAt).toBeNull();
    const merged = mergeHealthStates(state().getHealthDataSnapshot(), remote, { nowMs: now });
    expect(merged.foodLogs).toHaveLength(0);
    expect(merged.fastingSessions[0].endAt).toBeNull();
  });

  it('uses the stated Beijing time for an overnight meal, including when after midnight', async () => {
    await send('昨晚 23:15 吃了两个鸡蛋');
    expect(state().foodLogs[0]).toMatchObject({ date: yesterday, mealType: 'dinner' });
    expect(state().foodLogs[0].eatenAt).toBe('23:15');
    expect(state().fastingSessions[0].endAt).toBeNull();
  });

  it('keeps the v3 dial estimate when breakfast is reported at lunchtime without a time', async () => {
    await send('早餐吃了两个鸡蛋');
    expect(state().foodLogs[0].mealType).toBe('breakfast');
    expect(state().foodLogs[0].eatenAt).toBeUndefined();
    await send('今天早上8点半吃了一个苹果');
    expect(state().foodLogs[0].eatenAt).toBe('08:30');
  });

  it('does not interrupt for water, zero calories, future dates, untimed backfills or earlier meals', async () => {
    state().addWater(day, 300);
    state().addFoodLog({ ...food, date: day, calories: 0 });
    state().addFoodLog({ ...food, date: '2026-12-22' });
    await send('昨天吃了一个苹果');
    await send('昨晚 20:30 吃了一个苹果');
    expect(state().foodLogs).toHaveLength(4);
    expect(state().fastingSessions[0].endAt).toBeNull();
  });

  it('saves AI foods on response, leaves unrelated metrics pending, and survives navigation across midnight', async () => {
    const sent = Date.parse('2026-12-21T23:59:58+08:00');
    vi.setSystemTime(sent);
    const pending = send('我吃了一份佛跳墙', { images: [{ id: 'img', label: '图1', dataUrl: 'mock' }] });
    vi.setSystemTime(sent + 5000);
    state().setActiveTab('diary');
    state().setSelectedDate('2026-12-22');
    await send('我吃了一份佛跳墙');
    await pending;
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(state().foodLogs).toHaveLength(1);
    expect(state().foodLogs[0]).toMatchObject({ date: day, eatenAt: '23:59' });
    expect(state().fastingSessions[0].endAt).toBeNull();
    expect(state().dailySteps[day]).toBeUndefined();
    const last = useCoachChat.getState().messages.at(-1);
    expect(last?.actions).toMatchObject({ foods: [], steps: 5000 });
    expect(last?.mealIds).toEqual([state().foodLogs[0].id]);
    expect(last?.recordDate).toBe(day);
  });

  it.each([
    '推荐个午餐', '我没吃面', '明天打算吃面', '帮我看营养表', '我吃了面，别记账',
    '我吃了一点米饭', '我还没来得及吃两个鸡蛋', '他吃了一个鸡蛋', 'she ate an apple',
    '我妈吃了一个苹果', '打包两个鸡蛋', '早餐吃面好不好', '我今天还剩两个鸡蛋',
  ])(
    'prevents speculative model data from auto-logging %s', async (text) => {
      await send(text);
      expect(state().foodLogs).toHaveLength(0);
      expect(state().fastingSessions[0].endAt).toBeNull();
    },
  );

  it('ignores a replay of the same message while allowing the same food from a later report', async () => {
    await send('刚吃了一个苹果', { id: 'replayed' });
    await send('刚吃了一个苹果', { id: 'replayed' });
    expect(state().foodLogs).toHaveLength(1);
    await send('刚吃了一个苹果');
    expect(state().foodLogs).toHaveLength(2);
  });

  it('does not auto-save a model result that required a fallback weight', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => reply([{ ...food, grams: 0 }])));
    await send('我吃了佛跳墙');
    expect(state().foodLogs).toHaveLength(0);
    expect(useCoachChat.getState().messages.at(-1)?.actions?.needsFoodReview).toBe(true);
    expect(state().fastingSessions[0].endAt).toBeNull();
  });

  it('leaves a standalone photo for review even when a model returns food', async () => {
    await send('', { images: [{ id: 'i', label: '图1', dataUrl: 'mock' }] });
    expect(useCoachChat.getState().messages.at(-1)?.actions?.foods).toHaveLength(1);
    expect(state().foodLogs).toHaveLength(0);
  });

  it('does not restore a cleared conversation or save a late meal into another profile', async () => {
    const pending = send('我吃了一份佛跳墙');
    useCoachChat.getState().setMessages([]);
    await pending;
    expect(useCoachChat.getState().messages).toHaveLength(0);
    expect(state().foodLogs).toHaveLength(0);
    const second = send('我吃了一份佛跳墙');
    state().resetToFreshProfile({ name: 'Other' });
    await second;
    expect(state().foodLogs).toHaveLength(0);
    expect(useCoachChat.getState().messages.at(-1)?.actions).toBeUndefined();
  });

  it('requires confirmation if the model flags uncertainty or returns several meals', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify({ foods: [food], needsFoodReview: true }) } }],
    }))));
    await send('我吃了佛跳墙');
    expect(useCoachChat.getState().messages.at(-1)?.actions?.foods).toHaveLength(1);
    vi.stubGlobal('fetch', vi.fn(async () => reply([food, { ...food, mealType: 'dinner' as const }])));
    await send('我吃了佛跳墙');
    expect(useCoachChat.getState().messages.at(-1)?.actions?.foods).toHaveLength(2);
    expect(state().foodLogs).toHaveLength(0);
  });
});
