import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        // Tests unitaires : aucune base de données requise.
        test: { name: 'unit', include: ['src/**/*.test.ts'] },
      },
      {
        // Tests d'intégration : base de test PostgreSQL vidée puis migrée une fois par exécution.
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          globalSetup: ['test/global-setup.ts'],
          setupFiles: ['test/setup-env.ts'],
          // Une seule base de test partagée : les fichiers ne tournent pas en parallèle.
          fileParallelism: false,
        },
      },
    ],
  },
});
