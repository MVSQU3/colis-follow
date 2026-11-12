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

const MOT_DE_PASSE = 'motdepasse123';
const transitaireA = {
  nom: 'Moussa Diallo',
  telephone: '07 98 76 54 32',
  motDePasse: MOT_DE_PASSE,
  role: 'TRANSITAIRE',
  nomEntreprise: 'Fret Express',
};
const transitaireB = {
  nom: 'Ibrahim Konaté',
  telephone: '07 11 22 33 44',
  motDePasse: MOT_DE_PASSE,
  role: 'TRANSITAIRE',
  nomEntreprise: 'Cargo Sahel',
};

async function session(corps: object) {
  const res = await app.inject({ method: 'POST', url: '/auth/inscription', payload: corps });
  return res.json() as { utilisateur: { id: string }; jetonAcces: string };
}
const avecJeton = (jeton?: string) => (jeton ? { authorization: `Bearer ${jeton}` } : {});
const jourDecale = (jours: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
};
const enDate = (jour: string) => new Date(`${jour}T00:00:00.000Z`);

async function colisEnBase(transitaireId: string, extra: Record<string, unknown> = {}) {
  return prisma.colis.create({
    data: {
      codeSuivi: `CODE${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      transitaireId,
      nomClient: 'Awa',
      telephoneClient: '+2250700000000',
      mode: 'MARITIME',
      identifiantTransport: null,
      datePrevueInitiale: enDate(jourDecale(5)),
      datePrevueCourante: enDate(jourDecale(5)),
      ...extra,
    },
  });
}

const get = (suffixe: string, jeton?: string) =>
  app.inject({ method: 'GET', url: `/transitaire/colis${suffixe}`, headers: avecJeton(jeton) });

const UUID_INEXISTANT = '00000000-0000-4000-8000-000000000000';
const INTROUVABLE = { message: 'Colis introuvable.' };

describe('GET /transitaire/colis/:id (détail)', () => {
  it('renvoie le colis formaté avec son retard', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, {
      datePrevueInitiale: enDate(jourDecale(-3)),
      datePrevueCourante: enDate(jourDecale(-3)),
    });
    const res = await get(`/${colis.id}`, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: colis.id,
      codeSuivi: colis.codeSuivi,
      nomClient: 'Awa',
      telephoneClient: '+2250700000000',
      mode: 'MARITIME',
      statut: 'RECU_EN_CHINE',
      datePrevueInitiale: jourDecale(-3),
      datePrevueCourante: jourDecale(-3),
      livreLe: null,
      retard: { enRetard: true, joursRetard: 3 },
    });
    expect(res.json()).toHaveProperty('creeLe');
  });

  it('répond 404 pour un id inconnu, mal formé ou le colis d’un autre transitaire (même message)', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colisDeB = await colisEnBase(b.utilisateur.id);
    for (const id of [UUID_INEXISTANT, 'pas-un-uuid', colisDeB.id]) {
      const res = await get(`/${id}`, a.jetonAcces);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual(INTROUVABLE);
    }
  });

  it('répond 401 sans jeton', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    expect((await get(`/${colis.id}`)).statusCode).toBe(401);
  });
});

describe('GET /transitaire/colis/:id/reports', () => {
  it('liste les reports du plus ancien au plus récent, auteur limité à id et nom', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    await prisma.reportDate.create({
      data: {
        colisId: colis.id,
        ancienneDate: enDate(jourDecale(12)),
        nouvelleDate: enDate(jourDecale(20)),
        raison: 'Second',
        auteurId: t.utilisateur.id,
        date: new Date('2026-02-02T10:00:00.000Z'),
      },
    });
    await prisma.reportDate.create({
      data: {
        colisId: colis.id,
        ancienneDate: enDate(jourDecale(5)),
        nouvelleDate: enDate(jourDecale(12)),
        raison: 'Premier',
        auteurId: t.utilisateur.id,
        date: new Date('2026-01-01T10:00:00.000Z'),
      },
    });
    const res = await get(`/${colis.id}/reports`, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      {
        ancienneDate: jourDecale(5),
        nouvelleDate: jourDecale(12),
        raison: 'Premier',
        date: '2026-01-01T10:00:00.000Z',
        auteur: { id: t.utilisateur.id, nom: 'Moussa Diallo' },
      },
      {
        ancienneDate: jourDecale(12),
        nouvelleDate: jourDecale(20),
        raison: 'Second',
        date: '2026-02-02T10:00:00.000Z',
        auteur: { id: t.utilisateur.id, nom: 'Moussa Diallo' },
      },
    ]);
    expect(res.body).not.toContain('motDePasse');
    expect(res.body).not.toContain('07 98');
  });

  it('renvoie un tableau vide sans report', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await get(`/${colis.id}/reports`, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it('répond 404 pour id inconnu, mal formé ou colis d’un autre transitaire', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colisDeB = await colisEnBase(b.utilisateur.id);
    for (const id of [UUID_INEXISTANT, 'pas-un-uuid', colisDeB.id]) {
      const res = await get(`/${id}/reports`, a.jetonAcces);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual(INTROUVABLE);
    }
  });

  it('répond 401 sans jeton', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    expect((await get(`/${colis.id}/reports`)).statusCode).toBe(401);
  });
});
