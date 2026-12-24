import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { readLaunch } from '@/lib/launch';
import { loadNewVersion } from '@/lib/newVersion';
import { registerLeanPulseServiceWorker } from '@/lib/pwaAndStorage';
import { connectVault, openVault } from '@/lib/vaultStorage';
import { useHealthStore } from '@/store/useHealthStore';

registerLeanPulseServiceWorker();
window.addEventListener('vite:preloadError', () => void loadNewVersion());

async function mountApp() {
  // Records may have to come from IndexedDB: localStorage was swept, damaged or too small
  if (await openVault()) await useHealthStore.persist.rehydrate();
  connectVault({
    adopt: (state) => useHealthStore.getState().adoptLocalState(state),
    setProblem: (problem) => useHealthStore.getState().setStorageProblem(problem),
  });

  const launch = readLaunch(window.location.search);
  if (launch) {
    const app = useHealthStore.getState();
    if (launch.kind === 'log') app.openQuickLog({ text: launch.text });
    else if (launch.kind === 'weigh') app.setQuickWeighOpen(true);
    else app.setActiveTab(launch.tab);
    // Reloading should not ask again
    window.history.replaceState(null, '', window.location.pathname);
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

void mountApp();
