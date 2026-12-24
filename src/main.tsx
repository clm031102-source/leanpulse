import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { registerLeanPulseServiceWorker } from '@/lib/pwaAndStorage';
import { connectVault, openVault } from '@/lib/vaultStorage';
import { useHealthStore } from '@/store/useHealthStore';

registerLeanPulseServiceWorker();

async function mountApp() {
  // Records may have to come from IndexedDB: localStorage was swept, damaged or too small
  if (await openVault()) await useHealthStore.persist.rehydrate();
  connectVault({
    adopt: (state) => useHealthStore.getState().adoptLocalState(state),
    setProblem: (problem) => useHealthStore.getState().setStorageProblem(problem),
  });

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

void mountApp();
