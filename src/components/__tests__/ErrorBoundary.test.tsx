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

    expect(screen.getByText(/安全防护已拦截异常/)).toBeInTheDocument();
    expect(screen.getByText(/Simulated chart crash/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /紧急导出本地备份/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /安全恢复界面/ })).toBeInTheDocument();
    spy.mockRestore();
  });
});
