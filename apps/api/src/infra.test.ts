import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// apps/api/src/infra.test.ts -> racine du dépôt
const racine = resolve(fileURLToPath(import.meta.url), '../../../..');
const lire = (chemin: string): string => readFileSync(resolve(racine, chemin), 'utf8');

describe('docker-compose.yml', () => {
  it('déclare un service postgres basé sur l’image postgres:17', () => {
    const yaml = lire('docker-compose.yml');
    expect(yaml).toMatch(/^\s*postgres:\s*$/m);
    expect(yaml).toMatch(/image:\s*["']?postgres:17/);
  });

  it('définit un healthcheck pour postgres', () => {
    expect(lire('docker-compose.yml')).toMatch(/healthcheck:/);
  });

  it('déclare un volume nommé pour les données', () => {
    expect(lire('docker-compose.yml')).toMatch(/^volumes:\s*$/m);
  });

  it('monte un script d’init qui crée la base de test', () => {
    expect(lire('docker-compose.yml')).toMatch(/docker-entrypoint-initdb\.d/);
  });
});

describe('apps/api/.env.example', () => {
  it('documente DATABASE_URL sans valeur', () => {
    expect(lire('apps/api/.env.example')).toMatch(/^DATABASE_URL=\s*$/m);
  });

  it('documente DATABASE_URL_TEST sans valeur', () => {
    expect(lire('apps/api/.env.example')).toMatch(/^DATABASE_URL_TEST=\s*$/m);
  });
});

describe('.github/workflows/ci.yml', () => {
  const workflow = (): string => lire('.github/workflows/ci.yml');

  it('se déclenche sur les pull requests et sur les push vers main', () => {
    const yaml = workflow();
    expect(yaml).toMatch(/^on:\s*$/m);
    expect(yaml).toMatch(/^\s+pull_request:/m);
    // pull_request_target exécuterait le code de la PR avec les secrets du dépôt.
    expect(yaml).not.toMatch(/pull_request_target/);
    expect(yaml).toMatch(/^\s+push:\s*\n\s+branches:\s*\[\s*["']?main["']?\s*\]/m);
  });

  it('limite les permissions du jeton à la lecture du contenu', () => {
    expect(workflow()).toMatch(/^permissions:\s*\n\s+contents:\s*read\s*$/m);
  });

  it('démarre un service postgres basé sur l’image postgres:17', () => {
    const yaml = workflow();
    expect(yaml).toMatch(/^\s+services:\s*$/m);
    expect(yaml).toMatch(/^\s+postgres:\s*$/m);
    expect(yaml).toMatch(/image:\s*["']?postgres:17/);
  });

  it('fournit DATABASE_URL_TEST vers 127.0.0.1 avec une base finissant par _test', () => {
    expect(workflow()).toMatch(
      /DATABASE_URL_TEST:\s*["']?postgres(ql)?:\/\/\S*@127\.0\.0\.1:\d+\/\w+_test["']?\s*$/m,
    );
  });

  it('installe pnpm et met en cache pnpm via setup-node', () => {
    const yaml = workflow();
    expect(yaml).toMatch(/uses:\s*pnpm\/action-setup@/);
    expect(yaml).toMatch(/uses:\s*actions\/setup-node@/);
    expect(yaml).toMatch(/cache:\s*["']?pnpm["']?/);
  });

  it('exécute install, lint, typecheck, test puis build dans cet ordre', () => {
    const yaml = workflow();
    const ordre = [
      'pnpm install --frozen-lockfile',
      'pnpm lint',
      'pnpm typecheck',
      'pnpm test',
      'pnpm build',
    ].map((cmd) => yaml.search(new RegExp(String.raw`^\s*-?\s*run:\s*${cmd}\s*$`, 'm')));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
  });

  it('épingle chaque action par un SHA de commit de 40 caractères', () => {
    const usages = workflow().match(/^\s*-?\s*uses:\s*\S+/gm) ?? [];
    expect(usages.length).toBeGreaterThan(0);
    for (const ligne of usages) {
      expect(ligne).toMatch(/@[0-9a-f]{40}\b/);
    }
  });

  it('ne masque aucun échec (ni continue-on-error ni || true)', () => {
    const yaml = workflow();
    expect(yaml).toMatch(/jobs:/);
    expect(yaml).not.toMatch(/continue-on-error/);
    expect(yaml).not.toMatch(/\|\|\s*true/);
  });
});
