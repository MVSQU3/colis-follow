import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { urlBaseDeTest } from './base-de-test.js';

const dossierApi = fileURLToPath(new URL('..', import.meta.url));

/** Une fois par exécution : remet la base de test à zéro et applique toutes les migrations. */
export default function setup(): void {
  const url = urlBaseDeTest();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'reset', '--force'], {
    cwd: dossierApi,
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}
