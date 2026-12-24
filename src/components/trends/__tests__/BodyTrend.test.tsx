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
});
