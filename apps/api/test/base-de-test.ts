import { chargerFichierEnv } from '../src/env-fichier.js';

/**
 * Renvoie l'URL de la base de test, après garde-fous : elle doit exister,
 * viser une base dont le nom finit par `_test` et différer de DATABASE_URL (dev).
 * Ne modifie pas process.env.
 */
export function urlBaseDeTest(): string {
  chargerFichierEnv();
  const urlTest = process.env.DATABASE_URL_TEST;
  if (!urlTest) {
    throw new Error(
      'DATABASE_URL_TEST est obligatoire pour les tests (voir apps/api/.env.example) ; démarrer la base avec `pnpm db:up`.',
    );
  }
  const nomBase = new URL(urlTest).pathname.replace(/^\//, '');
  if (!nomBase.endsWith('_test')) {
    throw new Error(
      `DATABASE_URL_TEST doit viser une base dont le nom finit par _test (reçu : « ${nomBase} »).`,
    );
  }
  if (urlTest === process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL_TEST ne doit pas être la base de développement (DATABASE_URL).');
  }
  return urlTest;
}
