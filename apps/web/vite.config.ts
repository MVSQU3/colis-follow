/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Même origine que l'API : le cookie httpOnly du renouvellement (path /auth) fonctionne sans CORS.
    // API_PROXY_CIBLE : autre API que celle de développement (tests e2e, voir apps/e2e).
    proxy: Object.fromEntries(
      ['/auth', '/transitaire', '/client'].map((chemin) => [
        chemin,
        process.env.API_PROXY_CIBLE ?? 'http://localhost:3000',
      ]),
    ),
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
});
