import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OnboardingModal } from '@/components/modals/OnboardingModal';
import { QuickFoodModal } from '@/components/modals/QuickFoodModal';
import { useHealthStore } from '@/store/useHealthStore';

/** Types without leaving the field, the way people do before reaching for the button */
const type = (label: RegExp, value: string) => {
  const field = screen.getByRole('spinbutton', { name: label });
  for (let i = 1; i <= value.length; i++) fireEvent.change(field, { target: { value: value.slice(0, i) } });
};

describe('the button is ready as soon as the last number is typed', () => {
  beforeEach(() => useHealthStore.getState().resetToFreshProfile());
  afterEach(cleanup);

  it('in the first-run setup', () => {
    render(<OnboardingModal />);
    type(/年龄/, '30');
    type(/身高/, '170');
    type(/现在多重/, '70');
    const start = screen.getByRole('button', { name: '开始' });
    expect(start).toBeDisabled();
    type(/想到多少/, '64.5');
    expect(start).toBeEnabled();
    fireEvent.click(start);
    expect(useHealthStore.getState().profile).toMatchObject({ age: 30, heightCm: 170, startWeightKg: 70, targetWeightKg: 64.5 });
  });

  it('when only the calories are known', () => {
    useHealthStore.getState().setQuickFoodMeal('lunch');
    render(<QuickFoodModal />);
    fireEvent.click(screen.getByRole('button', { name: '只记热量' }));
    type(/^热量/, '620');
    fireEvent.click(screen.getByRole('button', { name: /^记/ }));
    expect(useHealthStore.getState().foodLogs).toMatchObject([{ calories: 620 }]);
  });

  it('when copying a label', () => {
    useHealthStore.getState().setQuickFoodMeal('lunch');
    render(<QuickFoodModal />);
    fireEvent.click(screen.getByRole('button', { name: '抄包装' }));
    type(/^能量/, '1200');
    fireEvent.click(screen.getByRole('button', { name: '记上' }));
    expect(useHealthStore.getState().foodLogs).toHaveLength(1);
  });

  it('still waits for the end of a number that is not in range yet', () => {
    render(<OnboardingModal />);
    type(/年龄/, '1');
    expect(screen.getByRole('spinbutton', { name: /年龄/ })).toHaveValue(1);
    type(/年龄/, '16');
    expect(screen.getByText(/还在长身体/)).toBeInTheDocument();
  });
});
