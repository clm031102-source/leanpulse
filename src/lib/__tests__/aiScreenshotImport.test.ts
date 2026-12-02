import { describe, expect, it } from 'vitest';
import { parseAiExtractionJson } from '@/lib/aiScreenshotImport';

describe('aiScreenshotImport (DeepSeek Vision JSON sanitization & guardrails)', () => {
  it('strips markdown JSON fences and parses multi-entity health screenshot cleanly', () => {
    const raw = `\`\`\`json
    {
      "detectedScene": "mixed",
      "summaryZh": "识别到外卖鸡胸肉沙拉、体脂秤与步数",
      "foods": [
        {
          "name": "鸡胸肉藜麦沙拉",
          "mealType": "lunch",
          "grams": 400,
          "servingLabel": "1份 (400g)",
          "calories": 460,
          "protein": 38,
          "carbs": 42,
          "fat": 14,
          "fiber": 8
        }
      ],
      "weight": { "weightKg": 74.8, "bodyFatPct": 21.9 },
      "steps": 10240,
      "exercises": [{ "name": "慢跑", "category": "cardio", "durationMin": 30, "caloriesBurned": 280 }],
      "waterMl": 500,
      "sleep": { "hours": 7.5, "quality": 5 }
    }
    \`\`\``;

    const res = parseAiExtractionJson(raw);
    expect(res.detectedScene).toBe('mixed');
    expect(res.foods).toHaveLength(1);
    expect(res.foods[0].calories).toBe(460);
    expect(res.weight?.weightKg).toBe(74.8);
    expect(res.weight?.bodyFatPct).toBe(21.9);
    expect(res.steps).toBe(10240);
    expect(res.exercises[0].caloriesBurned).toBe(280);
    expect(res.waterMl).toBe(500);
    expect(res.sleep?.hours).toBe(7.5);
  });

  it('auto-corrects accidental kJ calorie output when macros indicate kcal', () => {
    const raw = JSON.stringify({
      detectedScene: 'nutrition_label',
      summaryZh: '包装标签',
      foods: [
        {
          name: '鸡胸肉丸',
          mealType: 'snack',
          grams: 100,
          calories: 540, // accidentally output kJ instead of ~129 kcal
          protein: 23,
          carbs: 2,
          fat: 3,
          fiber: 0,
        },
      ],
    });
    const res = parseAiExtractionJson(raw);
    expect(res.foods[0].calories).toBe(129);
  });

  it('converts Chinese jin (斤) scale screenshots cleanly into canonical kg', () => {
    const raw = JSON.stringify({
      detectedScene: 'scale_weight',
      summaryZh: '体脂秤截图',
      foods: [],
      weight: { weightKg: 150.4, unit: '斤', bodyFatPct: 22.0 },
    });
    const res = parseAiExtractionJson(raw);
    expect(res.weight?.weightKg).toBe(75.2);
  });
});
