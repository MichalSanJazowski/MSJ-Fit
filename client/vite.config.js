import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: { alias: { '@shared': path.resolve(here, '../shared') } },
  server: {
    port: 5173,
    fs: { allow: ['..'] }, // shared/ leży poza katalogiem klienta
    proxy: { '/api': { target: process.env.API_ORIGIN || 'http://localhost:3000', changeOrigin: false } },
  },
  preview: { port: 4173, proxy: { '/api': { target: process.env.API_ORIGIN || 'http://localhost:3000' } } },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false },
});
