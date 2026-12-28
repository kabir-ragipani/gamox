import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Multi-page build keeping the exact public URLs:
//   /            -> redirect to TV hub
//   /apps/tv/    -> TV hub        /apps/controller/ -> phone remote/Smooth
//   /apps/lightning/ -> LIGHTNING lobby   /apps/lightning-controller/ -> phone wheel
// Static game/assets are copied into dist by scripts/copy-static.mjs so the
// ~64 MB LIGHTNING bundle is never processed by the bundler.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        tv: resolve(__dirname, 'apps/tv/index.html'),
        controller: resolve(__dirname, 'apps/controller/index.html'),
        lab: resolve(__dirname, 'apps/tv/lab.html'),
        lightning: resolve(__dirname, 'apps/lightning/index.html'),
        lightningController: resolve(__dirname, 'apps/lightning-controller/index.html'),
      },
    },
  },
  server: {
    host: true,
    proxy: { '/signal': { target: 'ws://localhost:8080', ws: true } },
  },
});
