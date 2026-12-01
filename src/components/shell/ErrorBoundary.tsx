import React from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';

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
      a.download = `leanpulse-emergency-backup-${new Date().toISOString().slice(0, 10)}.json`;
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
      <div className="flex min-h-screen items-center justify-center bg-[#080c12] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-3xl border border-amber-500/30 bg-[#101620] p-6 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">LeanPulse 轻律 · 安全防护已拦截异常</h1>
              <p className="text-xs text-slate-400">你的所有减脂与饮食记录均完整保存在本地，未受影响</p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/60 p-3 font-mono text-xs text-amber-300">
            {this.state.errorMessage}
          </div>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={this.handleEmergencyExport}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Download className="h-4 w-4" />
              紧急导出本地备份
            </button>
            <button
              type="button"
              onClick={this.handleRecover}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" />
              安全恢复界面
            </button>
          </div>
        </div>
      </div>
    );
  }
}
