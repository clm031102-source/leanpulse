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

  it('keeps one weigh-in a day: a second reading replaces the first, and undo brings the first back', () => {
    const [first] = s().weightLogs;
    s().addWeightLog({ date: first.date, weightKg: first.weightKg - 0.6 });
    expect(s().weightLogs).toHaveLength(1);
    expect(s().weightLogs[0].weightKg).toBe(first.weightKg - 0.6);
    // Another device must not hand the replaced reading back
    expect(s().deletedIds?.[first.id]).toBeGreaterThan(0);
    s().toast!.undo!();
    expect(s().weightLogs).toHaveLength(1);
    expect(s().weightLogs[0].weightKg).toBe(first.weightKg);
  });

  it('removes every reading of a day that an older version left doubled up', () => {
    const [first] = s().weightLogs;
    useHealthStore.setState({ weightLogs: [first, { ...first, id: 'wt-second', weightKg: first.weightKg + 1, createdAt: first.createdAt + 5 }] });
    s().deleteWeightLog('wt-second');
    expect(s().weightLogs).toHaveLength(0);
    s().toast!.undo!();
    expect(s().weightLogs.map((w) => w.weightKg).sort()).toEqual([first.weightKg, first.weightKg + 1].sort());
  });

  it('keeps a saved profile inside believable ranges whatever a form sends', () => {
    s().updateProfile({ heightCm: 9999, age: -3, weeklyRateKg: -40, waterTargetMl: Number.NaN, name: 'x'.repeat(200) });
    const p = s().profile;
    expect(p.heightCm).toBeLessThanOrEqual(250);
    expect(p.age).toBeGreaterThanOrEqual(10);
    expect(p.weeklyRateKg).toBeGreaterThanOrEqual(-1.2);
    expect(Number.isFinite(p.waterTargetMl)).toBe(true);
    expect(p.name).toHaveLength(40);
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

describe('replacing the whole diary can be undone', () => {
  beforeEach(() => s().resetToFreshProfile());
  const meal = { date: '2026-01-05', mealType: 'lunch' as const, name: '面', grams: 300, servingLabel: '1碗', calories: 400, protein: 12, carbs: 70, fat: 6, fiber: 2 };

  it('starting over keeps the old records one tap away', () => {
    s().addFoodLog(meal);
    s().resetToFreshProfile({ name: '新的' });
    expect(s().foodLogs).toHaveLength(0);
    s().toast!.undo!();
    expect(s().foodLogs.map((f) => f.name)).toEqual(['面']);
    expect(s().preferences.showDemoBanner).toBe(false);
  });

  it('loading the sample over real records can be undone, and the sample never offers to undo itself', () => {
    s().addFoodLog(meal);
    s().loadDemoData();
    expect(s().preferences.showDemoBanner).toBe(true);
    s().toast!.undo!();
    expect(s().preferences.showDemoBanner).toBe(false);
    expect(s().foodLogs.map((f) => f.name)).toEqual(['面']);

    s().loadDemoData();
    s().resetToFreshProfile();
    expect(s().toast!.undo).toBeUndefined();
  });

  it('restoring a backup can be undone, repairs what it can and says how much', () => {
    s().addFoodLog(meal);
    const other = JSON.stringify({
      profile: { name: '备份里的人' },
      foodLogs: [
        { id: 'a', date: '2026-02-01', mealType: 'dinner', name: '饺子', grams: 200, servingLabel: '', calories: null, protein: 9, carbs: 30, fat: 8, fiber: 1, timestamp: 5 },
        { id: 'b', date: 'broken' },
      ],
    });
    expect(s().importJsonBackup(other).ok).toBe(true);
    expect(s().foodLogs.map((f) => f.name)).toEqual(['饺子']);
    expect(s().foodLogs[0].calories).toBe(0);
    expect(s().toast!.message).toContain('2');
    // Lists the file did not mention stay as they were
    expect(s().habits.length).toBeGreaterThan(0);
    s().toast!.undo!();
    expect(s().foodLogs.map((f) => f.name)).toEqual(['面']);
  });

  it('a synced copy with damaged records cannot break the diary', () => {
    const snap = s().getHealthDataSnapshot();
    s().applyCloudSyncedState(
      { ...snap, foodLogs: [{ id: 'x', date: '2026-03-01', mealType: 'lunch', name: '汤', calories: 'many' }, 7] as never, habitCheckIns: null as never },
      { rev: 2, updatedAt: null, updatedBy: null, silent: true },
    );
    expect(s().foodLogs).toHaveLength(1);
    expect(s().foodLogs[0].calories).toBe(0);
    expect(s().habitCheckIns).toEqual({});
  });
});
