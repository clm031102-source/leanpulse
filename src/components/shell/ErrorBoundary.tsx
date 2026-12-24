import React from 'react';
import { toLocalIsoDate } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { saveFile } from '@/lib/saveFile';
import { useHealthStore } from '@/store/useHealthStore';
import { Button } from '@/components/ui/Primitives';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  saveNote: string;
}

const say = (zh: string, en: string) => tr(useHealthStore.getState().preferences.locale, zh, en);

/** The records in memory are the newest. If even they cannot be read, what is stored will do */
function newestRecords(): string {
  try {
    return useHealthStore.getState().exportJsonBackup();
  } catch {
    return window.localStorage.getItem('leanpulse-health-os-v2') ?? window.localStorage.getItem('leanpulse-health-os-v1') ?? '{}';
  }
}

interface Props {
  children: React.ReactNode;
  /** Replaced in tests */
  reload?: () => void;
}

export class ErrorBoundary extends React.Component<Props, ErrorBoundaryState> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '', saveNote: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message ?? '', saveNote: '' };
  }

  handleEmergencyExport = async () => {
    const outcome = await saveFile(newestRecords(), `leanpulse-emergency-backup-${toLocalIsoDate()}.json`, 'application/json').catch(() => 'failed' as const);
    if (outcome === 'cancelled') return;
    this.setState({
      saveNote:
        outcome === 'failed'
          ? say('没存成。先别清除数据，关掉应用再打开试试。', 'Not saved. Do not clear anything yet; close the app and open it again.')
          : outcome === 'shared'
            ? say('已经交给你选的应用。这个文件在“方案和数据”里可以恢复。', 'Handed to the app you picked. You can restore this file under Plan & data.')
            : say('存好了，在“方案和数据”里可以恢复它。', 'Saved. You can restore it under Plan & data.'),
    });
  };

  handleRecover = () => {
    // Drawing again is enough for a slip. A page whose file did not arrive needs a fresh start,
    // unless the device is full and the last records would go with it
    if (useHealthStore.getState().storageProblem) this.setState({ hasError: false, errorMessage: '', saveNote: '' });
    else (this.props.reload ?? (() => window.location.reload()))();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    const unsaved = useHealthStore.getState().storageProblem;

    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas p-6 text-ink">
        <div className="w-full max-w-md">
          <h1 className="font-display text-[34px] leading-tight">{say('这一页出错了', 'This page broke')}</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            {unsaved
              ? say(
                  '刚记的还没有存住。先把记录存一份出来，再点重新打开。',
                  'What you just logged is not saved yet. Save a copy of your records first, then try again.',
                )
              : say(
                  '你的记录还在这台设备上，没有丢。先试试重新打开；还不行的话，把记录存一份出来。',
                  'Your records are still on this device. Try opening the page again; if that fails, save a copy of them.',
                )}
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant={unsaved ? 'subtle' : 'primary'} onClick={this.handleRecover}>{say('重新打开', 'Try again')}</Button>
            <Button variant={unsaved ? 'primary' : 'subtle'} onClick={this.handleEmergencyExport}>{say('把记录存出来', 'Save my records')}</Button>
          </div>
          {this.state.saveNote && <p role="status" className="mt-3 text-sm text-ink">{this.state.saveNote}</p>}
          {this.state.errorMessage && (
            <p className="mt-6 break-words border-t border-line pt-3 text-xs text-ink-3">{this.state.errorMessage}</p>
          )}
        </div>
      </div>
    );
  }
}
