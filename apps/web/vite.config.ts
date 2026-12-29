import { fileURLToPath } from 'node:url';
import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwind()],
  // One .env file for the whole repository. Only VITE_ values reach the browser.
  envDir: fileURLToPath(new URL('../..', import.meta.url)),
  server: { port: 5173, strictPort: true },
  preview: { port: mode === 'gallery' ? 5174 : 5173, strictPort: true },
  // Everything in dist is public, so no source maps
  build: { sourcemap: false, outDir: mode === 'gallery' ? 'dist-gallery' : 'dist' },
}));
