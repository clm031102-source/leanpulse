import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StrengthCard } from '@/components/trends/StrengthCard';
import { useHealthStore } from '@/store/useHealthStore';
import type { ExerciseLogEntry } from '@/types/health';

const squat = (date: string, kg: number, reps = 5): ExerciseLogEntry => ({
  id: date, date, name: '器械抗阻 / 力量训练', category: 'strength', durationMin: 45, met: 5, caloriesBurned: 290, timestamp: 1,
  lifts: [{ id: 'squat', sets: [{ kg, reps }] }],
});
const show = (exerciseLogs: ExerciseLogEntry[]) => {
  useHealthStore.setState({ exerciseLogs, weightLogs: [] });
  return render(<StrengthCard date="2026-12-24" unit="kg" />);
};

describe('one lift on the strength card', () => {
  beforeEach(() => useHealthStore.getState().resetToFreshProfile());

  it('gives the figure that the comparison is about, not that of one tired day', () => {
    // 100 kg for five is about 117 kg for one; the last session was a rep short of that
    show([squat('2026-11-10', 100), squat('2026-12-01', 100), squat('2026-12-15', 100), squat('2026-12-22', 100, 4)]);
    expect(screen.getByText('117', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('近两周最好，和 11/10 前后一样')).toBeInTheDocument();
  });

  it('says how far it went, either way', () => {
    show([squat('2026-11-10', 100), squat('2026-12-15', 105)]);
    expect(screen.getByText('近两周最好，比 11/10 前后高 5.0%')).toBeInTheDocument();
  });

  it('says down when it went down', () => {
    show([squat('2026-11-10', 100), squat('2026-12-15', 95)]);
    expect(screen.getByText('近两周最好，比 11/10 前后低 5.0%')).toBeInTheDocument();
  });

  it('draws a small dip as a small dip', () => {
    const { container } = show([squat('2026-11-10', 100), squat('2026-12-01', 100), squat('2026-12-15', 100), squat('2026-12-22', 100, 4)]);
    const line = [...container.querySelectorAll('svg path')].map((p) => p.getAttribute('d') ?? '').find((d) => d.startsWith('M') && d.includes('L'))!;
    const ys = [...line.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
    expect(ys).toHaveLength(4);
    // The plot is 82 px tall
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(82 / 4);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(2);
  });
});
