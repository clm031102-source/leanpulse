import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tape } from '../Tape';

afterEach(cleanup);
const figures = () => [...document.querySelectorAll('.tape-figure')].map((f) => f.textContent);
const tape = (props: Partial<React.ComponentProps<typeof Tape>>) =>
  render(<Tape value={30} min={12} max={40} step={1} every={5} label="t" text="" mark={String} onChange={() => {}} {...props} />);

describe('the measuring tape', () => {
  it('carries round figures wherever it begins', () => {
    tape({});
    expect(figures()).toEqual(['15', '20', '25', '30', '35', '40']);
    cleanup();
    tape({ value: 40, min: 5, max: 60, step: 5, every: 3 });
    expect(figures()).toEqual(['15', '30', '45', '60']);
    cleanup();
    tape({ value: 71.2, min: 62, max: 64, step: 0.1, every: 10 });
    expect(figures()).toEqual(['62', '63', '64']);
  });

  it('is a slider for the keyboard', () => {
    const change = vi.fn();
    tape({ onChange: change });
    const slider = screen.getByRole('slider');
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(change).toHaveBeenLastCalledWith(31);
    fireEvent.keyDown(slider, { key: 'PageDown' });
    expect(change).toHaveBeenLastCalledWith(25);
    fireEvent.keyDown(slider, { key: 'End' });
    expect(change).toHaveBeenLastCalledWith(40);
  });
});
