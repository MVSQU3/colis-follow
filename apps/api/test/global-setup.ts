import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { urlBaseDeTest } from './base-de-test.js';

const dossierApi = fileURLToPath(new URL('..', import.meta.url));

/** CLI Prisma du projet, lancé par node : ne dépend ni du pnpm global ni d'un shell. */
const require = createRequire(import.meta.url);
const cliPrisma = join(dirname(require.resolve('prisma/package.json')), 'build', 'index.js');

/**
 * Une fois par exécution : vide la base de test puis applique toutes les migrations,
 * comme en production (`migrate deploy` sur une base vide).
 * SQL brut justifié : recréer le schéma `public` est l'équivalent de `prisma migrate reset`,
 * que Prisma 7 refuse quand un agent IA lance les tests. La cible est garantie par
 * `urlBaseDeTest()` (nom en `_test`, différente de la base de développement).
 */
export default async function setup(): Promise<void> {
  const url = urlBaseDeTest();

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  } finally {
    await client.end();
  }

  execFileSync(process.execPath, [cliPrisma, 'migrate', 'deploy'], {
    cwd: dossierApi,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}
