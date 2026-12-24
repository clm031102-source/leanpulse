import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BodyTrend } from '@/components/trends/BodyTrend';
import { useHealthStore } from '@/store/useHealthStore';

describe('measurements over time', () => {
  afterEach(() => {
    cleanup();
    useHealthStore.getState().resetToFreshProfile();
  });

  it('go by their dates, even when an older one was added last', () => {
    useHealthStore.setState({
      bodyMeasurements: [
        { id: 'b2', date: '2026-12-20', waistCm: 80 },
        { id: 'b1', date: '2026-12-06', waistCm: 84 },
      ],
    });
    render(<BodyTrend date="2026-12-24" unit="kg" weightKg={71} />);
    expect(screen.getByText('80', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText(/12\/06/, { selector: 'p, div, span' })).toHaveTextContent('-4');
  });

  it('are drawn to one scale, so the chest does not seem to shrink like the waist', () => {
    useHealthStore.setState({
      bodyMeasurements: [
        { id: 'b1', date: '2026-12-01', waistCm: 88, chestCm: 97 },
        { id: 'b2', date: '2026-12-15', waistCm: 84, chestCm: 96.5 },
      ],
    });
    const { container } = render(<BodyTrend date="2026-12-24" unit="kg" weightKg={71} />);
    const drop = (label: string) => {
      const d = [...container.querySelectorAll(`svg[aria-label="${label}"] path`)].map((p) => p.getAttribute('d') ?? '').find((x) => x.includes('L'))!;
      const [a, b] = [...d.matchAll(/[ML][\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
      return b - a;
    };
    expect(drop('腰围变化')).toBeGreaterThan(drop('胸围变化') * 5);
  });
});
