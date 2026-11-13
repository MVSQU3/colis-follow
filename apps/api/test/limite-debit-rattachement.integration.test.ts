import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { fermerPrisma } from '../src/db/client.js';
import { reinitialiserBase } from './db.js';

// Limite basse pour ce fichier seulement (setup-env la relève pour les autres).
process.env.RATTACHEMENT_LIMITE_PAR_MINUTE = '3';
const app = buildApp();

beforeEach(async () => {
  await reinitialiserBase();
});

afterAll(async () => {
  await app.close();
  await fermerPrisma();
});

async function jetonClient(): Promise<string> {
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
  return res.json().jetonAcces as string;
}

// Code au bon format : seule la limite par IP peut produire un 429 ici.
const tenter = (ip: string, jeton: string) =>
  app.inject({
    method: 'POST',
    url: '/client/colis/rattachement',
    remoteAddress: ip,
    headers: { authorization: `Bearer ${jeton}` },
    payload: { code: '23456789AB' },
  });

describe('limite de débit par IP sur le rattachement', () => {
  it('au-delà de la limite, 429 en français avec Retry-After', async () => {
    const jeton = await jetonClient();
    const ip = '203.0.113.21';
    for (let i = 0; i < 3; i++) expect((await tenter(ip, jeton)).statusCode).toBe(404);
    const res = await tenter(ip, jeton);
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ message: 'Trop de requêtes. Réessayez dans une minute.' });
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('la 429 par IP porte un Retry-After numérique (secondes entières)', async () => {
    const jeton = await jetonClient();
    const ip = '203.0.113.24';
    for (let i = 0; i < 3; i++) await tenter(ip, jeton);
    const res = await tenter(ip, jeton);
    expect(res.statusCode).toBe(429);
    const attente = Number(res.headers['retry-after']);
    expect(Number.isInteger(attente)).toBe(true);
    expect(attente).toBeGreaterThanOrEqual(1);
  });

  it('la limite est propre à chaque IP', async () => {
    const jeton = await jetonClient();
    for (let i = 0; i < 4; i++) await tenter('203.0.113.22', jeton);
    expect((await tenter('203.0.113.23', jeton)).statusCode).toBe(404);
  });

  it('IPv6 : les adresses d’un même /64 partagent la limite', async () => {
    const jeton = await jetonClient();
    for (let i = 1; i <= 3; i++) await tenter(`2001:db8:0:1::${i}`, jeton);
    expect((await tenter('2001:db8:0:1:ffff::9', jeton)).statusCode).toBe(429);
    expect((await tenter('2001:db8:0:2::1', jeton)).statusCode).toBe(404);
  });
});
