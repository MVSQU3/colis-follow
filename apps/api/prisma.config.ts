import { chargerFichierEnv } from './src/env-fichier.js';
import { defineConfig } from 'prisma/config';

chargerFichierEnv();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Absente lors d'un simple `prisma generate` (installation, CI).
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
