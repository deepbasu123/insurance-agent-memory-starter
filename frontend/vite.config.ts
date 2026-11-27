import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The FastAPI backend serves the built app from app/static, so the build writes there.
// Vite resolves outDir from the project root (this folder), hence the relative path.
export default defineConfig({
  plugins: [react()],
  // Absolute asset URLs: the app also loads at /how-it-works/ (with the trailing slash), not only at /how-it-works.
  base: '/',
  server: {
    port: 5173,
    proxy: {
      // Plain pass-through. SSE chunks are forwarded as they arrive.
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: '../app/static',
    emptyOutDir: true,
    assetsDir: 'assets',
    sourcemap: false,
  },
});
