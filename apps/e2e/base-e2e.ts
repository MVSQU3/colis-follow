import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Fichier d'environnement local de l'API, facultatif (absent en CI). */
const fichierEnvApi = fileURLToPath(new URL('../api/.env', import.meta.url));

/** Par défaut : même serveur que la base d'intégration, base `colis_follow_e2e_test`. */
function deduireDeLaBaseDeTest(): string | undefined {
  const urlTest = process.env.DATABASE_URL_TEST;
  if (!urlTest) return undefined;
  const url = new URL(urlTest);
  url.pathname = '/colis_follow_e2e_test';
  return url.toString();
}

/**
 * Renvoie l'URL de la base e2e, après garde-fous : elle est vidée à chaque exécution, donc
 * hôte local, nom terminé par `_test`, et différente des bases de développement et d'intégration
 * (les tests d'intégration et l'e2e peuvent ainsi tourner sans se marcher dessus).
 * Charge apps/api/.env s'il existe, sans écraser les variables déjà définies.
 */
export function urlBaseE2e(): string {
  if (existsSync(fichierEnvApi)) process.loadEnvFile(fichierEnvApi);
  const brute = process.env.DATABASE_URL_E2E || deduireDeLaBaseDeTest();
  if (!brute) {
    throw new Error(
      'DATABASE_URL_E2E (ou à défaut DATABASE_URL_TEST) est obligatoire pour les tests e2e (voir apps/api/.env.example) ; démarrer la base avec `pnpm db:up`.',
    );
  }
  // Exposée aux tests (processus de travail Playwright) qui écrivent en base.
  process.env.DATABASE_URL_E2E = brute;
  const url = new URL(brute);
  const nomBase = url.pathname.replace(/^\//, '');
  const hotesLocaux = ['127.0.0.1', 'localhost', '[::1]'];
  if (!hotesLocaux.includes(url.hostname) && process.env.ALLOW_REMOTE_TEST_DB !== '1') {
    throw new Error(
      `DATABASE_URL_E2E doit viser une base locale (reçu : « ${url.hostname} ») ; ALLOW_REMOTE_TEST_DB=1 pour passer outre.`,
    );
  }
  if (!nomBase.endsWith('_test')) {
    throw new Error(
      `DATABASE_URL_E2E doit viser une base dont le nom finit par _test (reçu : « ${nomBase} »).`,
    );
  }
  // Comparaison par nom de base (pas par chaîne) : « localhost » et « 127.0.0.1 » désignent le même serveur.
  const nomsInterdits = [process.env.DATABASE_URL, process.env.DATABASE_URL_TEST]
    .filter((autre): autre is string => Boolean(autre))
    .map((autre) => new URL(autre).pathname.replace(/^\//, ''));
  if (nomsInterdits.includes(nomBase)) {
    throw new Error(
      `DATABASE_URL_E2E doit viser une autre base que DATABASE_URL (développement) et DATABASE_URL_TEST (intégration) (reçu : « ${nomBase} »).`,
    );
  }
  return brute;
}
