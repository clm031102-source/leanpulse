import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
// Starts listening for the browser's install offer before anything else can miss it
import '@/lib/installPrompt';
import { flushDiaryMirror, recoverDiary } from '@/lib/persistStorage';
import { registerLeanPulseServiceWorker } from '@/lib/pwaAndStorage';
import { useHealthStore } from '@/store/useHealthStore';

registerLeanPulseServiceWorker();

/** IndexedDB can hang without ever answering (some private modes); the app must open anyway */
function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([work.catch(() => fallback), new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), ms))]);
}

async function start() {
  // If the browser wiped or damaged the working copy, the second copy is put back first
  if (await within(recoverDiary(), 2000, false)) await within(useHealthStore.persist.rehydrate() ?? Promise.resolve(), 2000, undefined);

  // The second copy is written a moment after each change; closing the tab must not skip it
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushDiaryMirror();
  });
  window.addEventListener('pagehide', flushDiaryMirror);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

void start();
