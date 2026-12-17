import { defineConfig, loadEnv } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode }) => {
  // Lokalny backend wymaga X-Proxy-Secret, gdy w .env jest PROXY_SECRET — dev-proxy dokłada go tak jak przekaźnik na hostingu.
  const secret = loadEnv(mode, path.resolve(here, '..'), '').PROXY_SECRET;
  const headers = secret ? { 'X-Proxy-Secret': secret } : undefined;
  return {
  resolve: { alias: { '@shared': path.resolve(here, '../shared') } },
  server: {
    port: 5173,
    fs: { allow: ['..'] }, // shared/ leży poza katalogiem klienta
    proxy: { '/api': { target: process.env.API_ORIGIN || 'http://localhost:3000', changeOrigin: false, headers } },
  },
  preview: { port: 4173, proxy: { '/api': { target: process.env.API_ORIGIN || 'http://localhost:3000', headers } } },
  worker: { format: 'es' },
  build: { target: 'es2022', sourcemap: false },
  };
});
