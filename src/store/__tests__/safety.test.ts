import { beforeEach, describe, expect, it } from 'vitest';
import { useHealthStore } from '@/store/useHealthStore';
import { shortFoodName, foodLabel } from '@/lib/foodNames';
import { toLocalIsoDate } from '@/lib/date';

const s = () => useHealthStore.getState();

describe('deleting always has a way back', () => {
  beforeEach(() => s().resetToFreshProfile());

  it('restores a deleted weigh-in under a new id so another device cannot delete it again', () => {
    const [w] = s().weightLogs;
    s().deleteWeightLog(w.id);
    expect(s().weightLogs).toHaveLength(0);
    expect(s().deletedIds?.[w.id]).toBeGreaterThan(0);
    s().toast!.undo!();
    expect(s().weightLogs).toHaveLength(1);
    expect(s().weightLogs[0].weightKg).toBe(w.weightKg);
    expect(s().weightLogs[0].id).not.toBe(w.id);
  });

  it('restores a habit in its old position with its check-ins still attached', () => {
    const ids = s().habits.map((h) => h.id);
    s().toggleHabitCheckIn('2026-01-05', ids[1]);
    s().deleteHabit(ids[1]);
    expect(s().habits.map((h) => h.id)).not.toContain(ids[1]);
    s().toast!.undo!();
    expect(s().habits.map((h) => h.id)).toEqual(ids);
    expect(s().habitCheckIns['2026-01-05']).toContain(ids[1]);
    expect(s().deletedIds?.[ids[1]]).toBeUndefined();
  });

  it('logs a saved meal as one step with one undo', () => {
    const tpl = s().mealTemplates[0];
    s().applyMealTemplate(tpl.id, toLocalIsoDate());
    expect(s().foodLogs).toHaveLength(tpl.items.length);
    s().toast!.undo!();
    expect(s().foodLogs).toHaveLength(0);
  });
});

describe('sample data', () => {
  it('stays marked as a sample after its notice is closed, so it never syncs as real records', () => {
    s().loadDemoData();
    s().dismissDemoBanner();
    expect(s().demoNoticeHidden).toBe(true);
    expect(s().preferences.showDemoBanner).toBe(true);
  });
});

describe('restoring a backup', () => {
  beforeEach(() => s().resetToFreshProfile());

  it('refuses a file whose lists are damaged and changes nothing', () => {
    const before = s().weightLogs;
    const r = s().importJsonBackup(JSON.stringify({ profile: { name: 'x' }, foodLogs: [], weightLogs: 'oops' }));
    expect(r.ok).toBe(false);
    expect(s().weightLogs).toBe(before);
  });

  it('ignores fields it does not know, so a file cannot replace app functions', () => {
    const r = s().importJsonBackup(JSON.stringify({ profile: { name: 'x' }, foodLogs: [], addFoodLog: 'gone' }));
    expect(r.ok).toBe(true);
    expect(typeof s().addFoodLog).toBe('function');
    expect(s().profile.name).toBe('x');
    expect(s().profile.heightCm).toBeGreaterThan(0);
  });

  it('can be undone, and so can clearing everything', () => {
    s().addFoodLog({ date: '2026-01-05', mealType: 'lunch', name: '面', grams: 300, servingLabel: '1碗', calories: 400, protein: 12, carbs: 70, fat: 6, fiber: 2 });
    expect(s().importJsonBackup(JSON.stringify({ profile: { name: '别人' }, foodLogs: [] })).ok).toBe(true);
    expect(s().foodLogs).toHaveLength(0);
    s().toast!.undo!();
    expect(s().foodLogs[0].name).toBe('面');
    expect(s().profile.name).not.toBe('别人');

    s().resetToFreshProfile();
    expect(s().foodLogs).toHaveLength(0);
    s().toast!.undo!();
    expect(s().foodLogs[0].name).toBe('面');
  });

  it('round-trips its own export', () => {
    s().addFoodLog({ date: '2026-01-05', mealType: 'lunch', name: '面', grams: 300, servingLabel: '1碗', calories: 400, protein: 12, carbs: 70, fat: 6, fiber: 2 });
    const raw = s().exportJsonBackup();
    s().resetToFreshProfile();
    expect(s().foodLogs).toHaveLength(0);
    expect(s().importJsonBackup(raw).ok).toBe(true);
    expect(s().foodLogs[0].name).toBe('面');
  });
});

describe('food names', () => {
  it('shortens to what people actually say', () => {
    expect(shortFoodName('香煎/水煮鸡胸肉')).toBe('鸡胸肉');
    expect(shortFoodName('水煮鸡蛋 / 茶叶蛋')).toBe('水煮鸡蛋');
    expect(shortFoodName('广式白切鸡/去皮烧鸡饭 (少汁)')).toBe('去皮烧鸡饭');
    expect(shortFoodName('猪肉水饺')).toBe('猪肉水饺');
  });
  it('uses the English catalogue name in English and keeps custom names', () => {
    expect(foodLabel({ name: '水煮鸡蛋 / 茶叶蛋', foodId: 'boiled-egg' }, 'en')).toMatch(/egg/i);
    expect(foodLabel({ name: '妈妈的汤' }, 'en')).toBe('妈妈的汤');
  });
});
