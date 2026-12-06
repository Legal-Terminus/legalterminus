import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { ConfirmProvider } from './components/common/ConfirmDialog';
import { ToastProvider } from './components/common/ToastProvider';
import App from './App';
import './index.css';
import { hideNativeSplash, initNative } from './lib/native';

void initNative();

// #432: pages are lazy chunks. A tab opened before a deploy still asks for the old
// chunk names, which the new deploy no longer serves. Reload once to pick up the new
// build instead of showing an error; the guard stops a loop if the reload fails too.
window.addEventListener('vite:preloadError', (event) => {
  const KEY = 'lt-chunk-reload-at';
  let last = 0;
  try { last = Number(sessionStorage.getItem(KEY) ?? 0); } catch { /* storage blocked */ }
  if (Date.now() - last < 30_000) return; // already reloaded just now: let the error page show
  try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* storage blocked */ }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <App />
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>
);

void hideNativeSplash();
