import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// GitHub Pages note:
// `base: './'` makes every asset path relative, so the built site works no matter
// what your repository is called (https://<user>.github.io/<repo>/).
// The app uses a hash router (#/customers), so page refreshes never give a 404 on GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
  },
});
