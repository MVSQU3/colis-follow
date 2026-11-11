import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { urlBaseDeTest } from './base-de-test.js';

const dossierApi = fileURLToPath(new URL('..', import.meta.url));

/** CLI Prisma du projet, lancé par node : ne dépend ni du pnpm global ni d'un shell. */
const require = createRequire(import.meta.url);
const cliPrisma = join(dirname(require.resolve('prisma/package.json')), 'build', 'index.js');

/** Une fois par exécution : remet la base de test à zéro et applique toutes les migrations. */
export default function setup(): void {
  const url = urlBaseDeTest();
  execFileSync(process.execPath, [cliPrisma, 'migrate', 'reset', '--force'], {
    cwd: dossierApi,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
  });
}
