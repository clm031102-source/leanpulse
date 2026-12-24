import React from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { Button } from '@/components/ui/Primitives';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || '界面渲染遇到意外异常',
    };
  }

  handleEmergencyExport = () => {
    try {
      const raw =
        window.localStorage.getItem('leanpulse-health-os-v2') ||
        window.localStorage.getItem('leanpulse-health-os-v1') ||
        '{}';
      const blob = new Blob([raw], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `leanpulse-emergency-backup-${toLocalIsoDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // Ignore storage read errors in restricted frames
    }
  };

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink">
        <div className="w-full max-w-md">
          <h1 className="font-display text-[34px] leading-tight">这一页出错了</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            你的记录还在这台设备上，没有丢。先试试重新打开；还不行的话，把记录存一份出来。
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={this.handleRecover}>重新打开</Button>
            <Button variant="subtle" onClick={this.handleEmergencyExport}>把记录存出来</Button>
          </div>
          <p className="mt-6 break-words border-t border-line pt-3 text-xs text-ink-3">{this.state.errorMessage}</p>
        </div>
      </div>
    );
  }
}
