import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';

function BoomComponent() {
  throw new Error('Simulated chart crash');
  return null;
}

describe('ErrorBoundary crash-proof data protection', () => {
  it('catches runtime errors and offers emergency backup export & recovery', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <BoomComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText(/这一页出错了/)).toBeInTheDocument();
    expect(screen.getByText(/Simulated chart crash/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /把记录存出来/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /重新打开/ })).toBeInTheDocument();
    spy.mockRestore();
  });
});
