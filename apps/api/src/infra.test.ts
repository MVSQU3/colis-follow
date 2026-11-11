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
