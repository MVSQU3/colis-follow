import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { urlBaseE2e } from './base-e2e.js';

const dossierApi = fileURLToPath(new URL('../api/', import.meta.url));

/** CLI Prisma de l'API, lancé par node : ne dépend ni du pnpm global ni d'un shell. */
const requireApi = createRequire(join(dossierApi, 'package.json'));
const cliPrisma = join(dirname(requireApi.resolve('prisma/package.json')), 'build', 'index.js');

/**
 * Une fois par exécution : crée la base e2e si besoin (un volume Docker antérieur à son script
 * d'initialisation ne l'a pas), la vide, puis applique toutes les migrations comme en production.
 * SQL brut justifié : même raison que apps/api/test/global-setup.ts (Prisma 7 refuse
 * `migrate reset` lancé par un agent IA). La cible est garantie par `urlBaseE2e()`.
 */
export default async function setup(): Promise<void> {
  const url = urlBaseE2e();
  const nomBase = new URL(url).pathname.replace(/^\//, '');

  const urlMaintenance = new URL(url);
  urlMaintenance.pathname = '/postgres';
  const maintenance = new pg.Client({ connectionString: urlMaintenance.toString() });
  await maintenance.connect();
  try {
    const existe = await maintenance.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      nomBase,
    ]);
    if (existe.rowCount === 0) {
      // Identifiant validé par urlBaseE2e (suffixe _test) puis échappé : pas de paramètre possible ici.
      await maintenance.query(`CREATE DATABASE "${nomBase.replaceAll('"', '""')}"`);
    }
  } finally {
    await maintenance.end();
  }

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
