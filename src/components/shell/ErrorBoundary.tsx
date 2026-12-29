import React from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { downloadText } from '@/lib/download';
import { STORAGE_KEY } from '@/lib/persistStorage';
import { Button } from '@/components/ui';

interface Props {
  children: React.ReactNode;
  /** Show the message in place, leaving the rest of the app usable */
  inline?: boolean;
  /** Show nothing in place of what failed; the caller explains through `onError` */
  silent?: boolean;
  onError?: (error: Error) => void;
}

interface State {
  failed: boolean;
  message: string;
}

const isEnglish = () => document.documentElement.lang.startsWith('en');

/**
 * Whatever went wrong on screen, the diary is still in storage. This says so and offers a
 * copy of it without going through the app's own code. Around the whole app it is the last
 * line of defence; around one page it keeps the other pages working.
 */
export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { failed: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { failed: true, message: error?.message || '' };
  }

  componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  exportRaw = () => {
    try {
      downloadText(window.localStorage.getItem(STORAGE_KEY) || '{}', `leanpulse-emergency-backup-${toLocalIsoDate()}.json`);
    } catch {
      // Storage is not readable here; there is nothing more this screen can do
    }
  };

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.silent) return null;
    const en = isEnglish();
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const body = (
      <div className="w-full max-w-md">
        <h1 className="font-display text-[34px] leading-tight">{en ? 'This page hit an error' : '这一页出错了'}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          {offline
            ? en
              ? 'You are offline and this page has not been downloaded yet. Your records are safe on this device. Open it again once you are connected.'
              : '现在没有网络，这一页还没下载过。你的记录都在这台设备上，联网后再打开就好。'
            : en
              ? 'Your records are still on this device. Try opening it again. If that does not help, save a copy of your records first.'
              : '你的记录还在这台设备上，没有丢。先试试重新打开；还不行的话，把记录存一份出来。'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={() => this.setState({ failed: false, message: '' })}>{en ? 'Open again' : '重新打开'}</Button>
          <Button variant="subtle" onClick={this.exportRaw}>{en ? 'Save my records' : '把记录存出来'}</Button>
          <Button variant="ghost" onClick={() => window.location.reload()}>{en ? 'Reload' : '刷新页面'}</Button>
        </div>
        {this.state.message && <p className="mt-6 break-words border-t border-line pt-3 text-xs text-ink-3">{this.state.message}</p>}
      </div>
    );
    if (this.props.inline) return <div className="py-10 text-ink" role="alert">{body}</div>;
    return <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink" role="alert">{body}</div>;
  }
}
