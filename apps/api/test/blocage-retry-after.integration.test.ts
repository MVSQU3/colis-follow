import { randomInt } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { fermerPrisma, prisma } from '../src/db/client.js';
import { reinitialiserBase } from './db.js';

const app = buildApp();

beforeEach(async () => {
  await reinitialiserBase();
});

afterAll(async () => {
  await app.close();
  await fermerPrisma();
});

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function codeAleatoire(): string {
  let code = '';
  for (let i = 0; i < 10; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

async function client() {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/inscription',
    payload: {
      nom: 'Awa Traoré',
      telephone: '07 12 34 56 78',
      motDePasse: 'motdepasse123',
      role: 'CLIENT',
    },
  });
  const corps = res.json() as { utilisateur: { id: string }; jetonAcces: string };
  return { id: corps.utilisateur.id, jeton: corps.jetonAcces };
}

const rattacher = (jeton: string) =>
  app.inject({
    method: 'POST',
    url: '/client/colis/rattachement',
    payload: { code: codeAleatoire() },
    headers: { authorization: `Bearer ${jeton}` },
  });

describe('blocage par compte : délai restant', () => {
  it('juste après le blocage : retry-after entre 890 et 900 et « 15 minutes »', async () => {
    const { jeton } = await client();
    for (let i = 0; i < 5; i++) expect((await rattacher(jeton)).statusCode).toBe(404);
    const res = await rattacher(jeton);
    expect(res.statusCode).toBe(429);
    const attente = Number(res.headers['retry-after']);
    expect(Number.isInteger(attente)).toBe(true);
    expect(attente).toBeGreaterThanOrEqual(890);
    expect(attente).toBeLessThanOrEqual(900);
    expect(res.json().message).toBe(
      'Trop de tentatives de saisie de code. Réessayez dans 15 minutes.',
    );
  });

  it('blocage entamé (125 s restantes) : retry-after ≈ 125 et « 3 minutes »', async () => {
    const { id, jeton } = await client();
    for (let i = 0; i < 5; i++) await rattacher(jeton);
    const fin = new Date(Date.now() + 125_000);
    await prisma.$executeRaw`UPDATE "EchecRattachement" SET "bloqueJusquA" = ${fin} WHERE "clientId" = ${id}::uuid`;
    const res = await rattacher(jeton);
    expect(res.statusCode).toBe(429);
    const attente = Number(res.headers['retry-after']);
    expect(Number.isInteger(attente)).toBe(true);
    expect(attente).toBeGreaterThanOrEqual(120);
    expect(attente).toBeLessThanOrEqual(125);
    expect(res.json().message).toBe(
      'Trop de tentatives de saisie de code. Réessayez dans 3 minutes.',
    );
  });

  it('il reste moins d’une minute : « 1 minute » au singulier', async () => {
    const { id, jeton } = await client();
    for (let i = 0; i < 5; i++) await rattacher(jeton);
    const fin = new Date(Date.now() + 30_000);
    await prisma.$executeRaw`UPDATE "EchecRattachement" SET "bloqueJusquA" = ${fin} WHERE "clientId" = ${id}::uuid`;
    const res = await rattacher(jeton);
    expect(res.statusCode).toBe(429);
    const attente = Number(res.headers['retry-after']);
    expect(attente).toBeGreaterThanOrEqual(1);
    expect(attente).toBeLessThanOrEqual(30);
    expect(res.json().message).toBe(
      'Trop de tentatives de saisie de code. Réessayez dans 1 minute.',
    );
  });
});
