import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { fermerPrisma } from '../src/db/client.js';
import { reinitialiserBase } from './db.js';

// Limite basse pour ce fichier seulement (setup-env la relève pour les autres).
process.env.AUTH_LIMITE_PAR_MINUTE = '3';
// Un proxy de confiance (Caddy, 10.0.0.1) : l'IP du client vient de X-Forwarded-For.
process.env.TRUST_PROXY = '10.0.0.1';
const app = buildApp();
// Même API sans proxy de confiance : X-Forwarded-For doit être ignoré.
process.env.TRUST_PROXY = '';
const appSansProxy = buildApp();

beforeEach(async () => {
  await reinitialiserBase();
});

afterAll(async () => {
  await app.close();
  await appSansProxy.close();
  await fermerPrisma();
});

const connecter = (ip: string) =>
  app.inject({
    method: 'POST',
    url: '/auth/connexion',
    remoteAddress: ip,
    payload: { telephone: '07 55 55 55 55', motDePasse: 'mauvais-mot-de-passe' },
  });

describe('limite de débit par IP sur /auth/* (audit de sécurité)', () => {
  it('au-delà de la limite, 429 en français avec Retry-After, sans évaluer la requête', async () => {
    const ip = '203.0.113.1';
    for (let i = 0; i < 3; i++) expect((await connecter(ip)).statusCode).toBe(401);
    const res = await connecter(ip);
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ message: expect.stringContaining('Trop de requêtes') });
    expect(res.headers['retry-after']).toBeDefined();
  });

  it('la limite est propre à chaque IP', async () => {
    for (let i = 0; i < 4; i++) await connecter('203.0.113.2');
    expect((await connecter('203.0.113.3')).statusCode).toBe(401);
  });

  it('s’applique aussi à l’inscription, au renouvellement et à la déconnexion', async () => {
    const ip = '203.0.113.4';
    for (const url of ['/auth/inscription', '/auth/renouvellement', '/auth/deconnexion']) {
      const appel = () => app.inject({ method: 'POST', url, remoteAddress: ip, payload: {} });
      for (let i = 0; i < 3; i++) expect((await appel()).statusCode).not.toBe(429);
      expect((await appel()).statusCode).toBe(429);
    }
  });

  it('ne limite pas les routes hors /auth', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await app.inject({ method: 'GET', url: '/health', remoteAddress: '203.0.113.5' });
      expect(res.statusCode).toBe(200);
    }
  });

  it('derrière le proxy de confiance, chaque IP réelle (X-Forwarded-For) a sa propre limite', async () => {
    const viaProxy = (ipClient: string) =>
      app.inject({
        method: 'POST',
        url: '/auth/connexion',
        remoteAddress: '10.0.0.1',
        headers: { 'x-forwarded-for': ipClient },
        payload: { telephone: '07 55 55 55 55', motDePasse: 'mauvais-mot-de-passe' },
      });
    for (let i = 0; i < 3; i++) await viaProxy('198.51.100.1');
    expect((await viaProxy('198.51.100.1')).statusCode).toBe(429);
    expect((await viaProxy('198.51.100.2')).statusCode).toBe(401);
  });

  it('sans proxy de confiance, X-Forwarded-For est ignoré (pas d’usurpation d’IP)', async () => {
    const usurper = (ipAnnoncee: string) =>
      appSansProxy.inject({
        method: 'POST',
        url: '/auth/connexion',
        remoteAddress: '203.0.113.9',
        headers: { 'x-forwarded-for': ipAnnoncee },
        payload: { telephone: '07 55 55 55 55', motDePasse: 'mauvais-mot-de-passe' },
      });
    for (let i = 0; i < 3; i++) await usurper(`198.51.100.${i + 10}`);
    expect((await usurper('198.51.100.99')).statusCode).toBe(429);
  });

  it('une connexion qui ne vient pas du proxy de confiance ne peut pas fixer son IP', async () => {
    const usurper = (ipAnnoncee: string) =>
      app.inject({
        method: 'POST',
        url: '/auth/connexion',
        remoteAddress: '203.0.113.10',
        headers: { 'x-forwarded-for': ipAnnoncee },
        payload: { telephone: '07 55 55 55 55', motDePasse: 'mauvais-mot-de-passe' },
      });
    for (let i = 0; i < 3; i++) await usurper(`198.51.100.${i + 20}`);
    expect((await usurper('198.51.100.98')).statusCode).toBe(429);
  });
});
