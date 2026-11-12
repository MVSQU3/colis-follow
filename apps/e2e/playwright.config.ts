import { defineConfig, devices } from '@playwright/test';
import { urlBaseE2e } from './base-e2e.js';

// Ports dédiés : jamais réutiliser une API ou un web de développement branchés sur la base de dev.
const PORT_API = 3100;
const PORT_WEB = 5174;
const enCi = Boolean(process.env.CI);

const urlBase = urlBaseE2e();

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  // Un seul parcours, qui partage la base : pas de parallélisme.
  fullyParallel: false,
  workers: 1,
  forbidOnly: enCi,
  retries: enCi ? 1 : 0,
  reporter: enCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT_WEB}`,
    locale: 'fr-FR',
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // API lancée par node + tsx (pas de pnpm) : fonctionne aussi là où pnpm n'est pas dans le PATH.
      command: 'node --import tsx src/server.ts',
      cwd: '../api',
      url: `http://127.0.0.1:${PORT_API}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        HOST: '127.0.0.1',
        PORT: String(PORT_API),
        DATABASE_URL: urlBase,
        JWT_SECRET: 'secret-de-test-e2e-32-caracteres-minimum-ok',
        // Toutes les requêtes viennent de 127.0.0.1 ; chaque chargement de page renouvelle la session.
        AUTH_LIMITE_PAR_MINUTE: '100000',
      },
    },
    {
      command: `node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ${PORT_WEB} --strictPort`,
      cwd: '../web',
      url: `http://127.0.0.1:${PORT_WEB}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_CIBLE: `http://127.0.0.1:${PORT_API}` },
    },
  ],
});
