import { defineConfig } from 'vite';

export default defineConfig({
  base: '/play/nakama-match/',
  build: {
    outDir: 'out/play/nakama-match',
    emptyOutDir: true,
  },
});
