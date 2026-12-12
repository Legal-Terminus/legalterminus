import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig(() => ({
  // Firebase deployment: base should be '/portal/' so assets are at /portal/assets/...
  // Direct Cloud Run access: would need base='/' but we prioritize Firebase.
  // The Android and iPhone apps open this same hosted build (MobileApp/capacitor.config.ts
  // server.url): there is no separate mobile build.
  base: '/portal/',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@shared': path.resolve(__dirname, '../shared'),
    },
    // The shared/ workflow module (repo root) imports 'xstate' and would resolve
    // to the ROOT node_modules copy, while Portal uses its own — two copies in
    // the bundle and clashing type identities. Dedupe to Portal's single copy.
    dedupe: ['xstate', '@xstate/react'],
  },
  // `xlsx` is loaded on demand (Excel upload and download). In development Vite
  // only discovers such a dependency when it is first imported, then optimises
  // it and RELOADS the page — which wiped an open upload preview (#217's e2e).
  // Pre-bundling it up front avoids that. No effect on the production build.
  optimizeDeps: {
    include: ['xlsx'],
  },
  // #432: vendor libraries in their own chunks. Their hashes change only when a
  // library is upgraded, so a code-only deploy leaves them cached in every browser
  // and the app re-downloads only its own (small) chunks. Pages are lazy chunks
  // (routes/appRoutes.tsx).
  build: {
    rolldownOptions: {
      output: {
        // Higher priority captures first. A group also takes the dependencies of
        // what it captures, so react must come before the libraries built on it,
        // or react-dom ends up inside the editor chunk.
        codeSplitting: {
          groups: [
            { name: 'vendor-react', priority: 100, test: /[\\/]node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[\\/]/ },
            { name: 'vendor-firebase', priority: 90, test: /[\\/]node_modules[\\/](firebase|@firebase|@capacitor-firebase)[\\/]/ },
            { name: 'vendor-query', priority: 80, test: /[\\/]node_modules[\\/]@tanstack[\\/]/ },
            { name: 'vendor-icons', priority: 70, test: /[\\/]node_modules[\\/]lucide-react[\\/]/ },
            { name: 'vendor-capacitor', priority: 60, test: /[\\/]node_modules[\\/]@capacitor(-community)?[\\/]/ },
            { name: 'vendor-editor', priority: 50, test: /[\\/]node_modules[\\/](@tiptap|prosemirror-[^\\/]+)[\\/]/ },
            { name: 'vendor-flow', priority: 40, test: /[\\/]node_modules[\\/](@xyflow|@dagrejs)[\\/]/ },
            { name: 'vendor-xlsx', priority: 30, test: /[\\/]node_modules[\\/]xlsx[\\/]/ },
            { name: 'vendor-zip', priority: 30, test: /[\\/]node_modules[\\/]jszip[\\/]/ },
            // Any other library the first page needs. Libraries only lazy pages use
            // stay with those pages.
            { name: 'vendor', priority: 1, test: /[\\/]node_modules[\\/]/, tags: ['$initial' as const] },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // API_PROXY_TARGET lets a second checkout run beside another app on 5001
        // (e.g. API on 5101: API_PROXY_TARGET=http://localhost:5101 vite --port 5273).
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
}));
