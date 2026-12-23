import { defineConfig } from 'vite';

export default defineConfig({
  // relative asset paths, so the built game also runs from a sub-folder or a file host
  base: './',
  server: {
    host: true, // reachable from a phone on the same network
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 4600,
    assetsInlineLimit: 40000, // the four small font files travel inside the stylesheet
  },
});
