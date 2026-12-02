import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { ErrorBoundary } from '@/components/shell/ErrorBoundary';
import { registerLeanPulseServiceWorker } from '@/lib/pwaAndStorage';
import {
  bootstrapLocalVaultRecovery,
  mirrorSnapshotToIndexedDb,
} from '@/lib/durableStorage';
import { useHealthStore } from '@/store/useHealthStore';

registerLeanPulseServiceWorker();

function startIndexedDbAutoMirror(): void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  useHealthStore.subscribe(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem('leanpulse-health-os-v2');
        if (raw) {
          void mirrorSnapshotToIndexedDb(raw);
        }
      } catch {
        // ignore storage errors
      }
    }, 600);
  });
}

async function mountApp() {
  const recovered = await bootstrapLocalVaultRecovery();
  if (recovered) {
    // Rehydrate Zustand from the restored localStorage snapshot
    await useHealthStore.persist.rehydrate();
  }
  startIndexedDbAutoMirror();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </StrictMode>,
  );
}

void mountApp();
