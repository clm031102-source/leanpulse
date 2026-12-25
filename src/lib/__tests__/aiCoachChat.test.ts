import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildHealthContextBlock,
  parseCoachReplyWithActions,
  sendAiCoachChatTurn,
  SEVEN_PHOTO_DEMO_REPLY,
} from '@/lib/aiCoachChat';

describe('aiCoachChat (multi-photo assistant & structured action extraction)', () => {
  it('separates clean prose from trailing leanpulse-actions JSON block', () => {
    const raw = `你今天的早餐和午餐合计 1171 kcal，非常不错！

\`\`\`leanpulse-actions
{
  "detectedScene": "nutrition_label",
  "summaryZh": "早餐与午餐识别完成",
  "foods": [
    {
      "name": "全麦中式恰巴塔面包",
      "mealType": "breakfast",
      "grams": 97,
      "servingLabel": "2个 (97g)",
      "calories": 258,
      "protein": 11.7,
      "carbs": 43.0,
      "fat": 2.8,
      "fiber": 5.9
    }
  ],
  "weight": null,
  "steps": null,
  "exercises": [],
  "waterMl": null,
  "sleep": null
}
\`\`\``;

    const { displayText, actions } = parseCoachReplyWithActions(raw);
    expect(displayText).toBe('你今天的早餐和午餐合计 1171 kcal，非常不错！');
    expect(actions?.foods).toHaveLength(1);
    expect(actions?.foods[0].mealType).toBe('breakfast');
    expect(actions?.foods[0].calories).toBe(258);
  });

  it('returns null actions for pure conversational Q&A replies', () => {
    const { displayText, actions } = parseCoachReplyWithActions(
      '今晚还剩 600 kcal，建议吃 150g 白灼虾配清炒时蔬。',
    );
    expect(displayText).toContain('白灼虾');
    expect(actions).toBeNull();
  });

  it('injects live health context accurately and validates 7-photo exact math demo', () => {
    const ctx = buildHealthContextBlock({
      dateIso: '2026-12-01',
      userName: '林晨',
      currentWeightKg: 76.1,
      targetWeightKg: 70,
      targetCalories: 2200,
      consumedCalories: 1171,
      remainingCalories: 1029,
      targetProteinG: 130,
      consumedProteinG: 73,
      remainingProteinG: 57,
      waterMl: 1500,
      waterTargetMl: 2200,
      steps: 8200,
      weeklyTrendDeltaKg: -0.45,
    });
    expect(ctx).toContain('剩余 1029 kcal');
    expect(ctx).toContain('剩余 57 g');

    const demoTotalKcal = SEVEN_PHOTO_DEMO_REPLY.actions.foods.reduce(
      (s, f) => s + f.calories,
      0,
    );
    const demoTotalProtein = SEVEN_PHOTO_DEMO_REPLY.actions.foods.reduce(
      (s, f) => s + f.protein,
      0,
    );
    expect(demoTotalKcal).toBe(1171);
    expect(Number(demoTotalProtein.toFixed(1))).toBe(72.9);
  });
});

describe('a provider that never answers', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is given up on after two minutes, so that the next question can be asked', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise((_, fail) => {
      init.signal!.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError')));
    })));
    const turn = sendAiCoachChatTurn({
      config: { providerId: 'custom', baseUrl: 'https://ai.test/v1', model: 'm', apiKey: 'sk' },
      history: [], newUserText: '晚饭吃什么', newImages: [],
      healthContext: {
        dateIso: '2026-12-24', userName: '', currentWeightKg: 70, targetWeightKg: 65, targetCalories: 1600, consumedCalories: 0, remainingCalories: 1600,
        targetProteinG: 110, consumedProteinG: 0, remainingProteinG: 110, waterMl: 0, waterTargetMl: 2000, steps: 0, weeklyTrendDeltaKg: null,
      },
    });
    const said = expect(turn).rejects.toThrow('等了两分钟没有回音');
    await vi.advanceTimersByTimeAsync(120_000);
    await said;
  });
});
