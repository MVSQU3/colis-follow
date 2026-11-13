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

const MOT_DE_PASSE = 'motdepasse123';
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const TEL_A = '+2250712345678';
const TEL_B = '+2250544332211';
const UUID_INCONNU = '00000000-0000-4000-8000-000000000000';
const INTROUVABLE = 'Colis introuvable.';

const transitaire = {
  nom: 'Moussa Diallo',
  telephone: '07 98 76 54 32',
  motDePasse: MOT_DE_PASSE,
  role: 'TRANSITAIRE',
  nomEntreprise: 'Fret Express',
};
const clientA = {
  nom: 'Awa Traoré',
  telephone: '07 12 34 56 78',
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};
const clientB = {
  nom: 'Koffi Yao',
  telephone: '05 44 33 22 11',
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};

async function session(corps: object) {
  const res = await app.inject({ method: 'POST', url: '/auth/inscription', payload: corps });
  return res.json() as { utilisateur: { id: string }; jetonAcces: string };
}
const avecJeton = (jeton?: string) => (jeton ? { authorization: `Bearer ${jeton}` } : {});
const get = (url: string, jeton?: string) =>
  app.inject({ method: 'GET', url, headers: avecJeton(jeton) });

function codeAleatoire(): string {
  let code = '';
  for (let i = 0; i < 10; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}
const jourDecale = (jours: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
};
const enDate = (jour: string) => new Date(`${jour}T00:00:00.000Z`);

async function colisEnBase(transitaireId: string, extra: Record<string, unknown> = {}) {
  return prisma.colis.create({
    data: {
      codeSuivi: codeAleatoire(),
      transitaireId,
      nomClient: 'Awa',
      telephoneClient: TEL_A,
      mode: 'MARITIME',
      identifiantTransport: null,
      datePrevueInitiale: enDate(jourDecale(5)),
      datePrevueCourante: enDate(jourDecale(5)),
      ...extra,
    },
  });
}
const lier = (colisId: string, clientId: string, rattacheLe?: Date) =>
  prisma.colisLien.create({ data: { colisId, clientId, ...(rattacheLe ? { rattacheLe } : {}) } });

async function contexte() {
  const t = await session(transitaire);
  const a = await session(clientA);
  const b = await session(clientB);
  return { t, a, b, tid: t.utilisateur.id, aid: a.utilisateur.id, bid: b.utilisateur.id };
}

const INTERDITS = [
  'nomClient',
  'telephoneClient',
  'transitaireId',
  'retardNotifieLe',
  'misAJourLe',
  'transitaire',
  'auteur',
];

describe('critère 1 : liste paginée des colis du client', () => {
  it('renvoie les colis rattachés avec les champs attendus', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid, {
      datePrevueInitiale: enDate(jourDecale(-10)),
      datePrevueCourante: enDate(jourDecale(-4)),
    });
    await lier(c.id, aid);
    const res = await get('/client/colis', a.jetonAcces);
    expect(res.statusCode).toBe(200);
    const corps = res.json();
    expect(corps).toMatchObject({ total: 1, page: 1, parPage: 20 });
    expect(corps.elements).toHaveLength(1);
    expect(corps.elements[0]).toMatchObject({
      id: c.id,
      codeSuivi: c.codeSuivi,
      statut: c.statut,
      mode: 'MARITIME',
      datePrevueCourante: jourDecale(-4),
      datePrevueInitiale: jourDecale(-10),
      entrepriseTransitaire: 'Fret Express',
      retard: { enRetard: true, joursRetard: 4 },
    });
    expect(corps.elements[0].retard).toHaveProperty('retardCumuleJours');
  });

  it('ne sort jamais les champs réservés au transitaire', async () => {
    const { tid, a, aid } = await contexte();
    await lier((await colisEnBase(tid)).id, aid);
    const el = (await get('/client/colis', a.jetonAcces)).json().elements[0];
    expect(el).toBeDefined();
    for (const champ of INTERDITS) expect(el).not.toHaveProperty(champ);
  });

  it('trie par date de rattachement décroissante, puis id décroissant', async () => {
    const { tid, a, aid } = await contexte();
    const ancien = await colisEnBase(tid);
    const recent = await colisEnBase(tid);
    const egal1 = await colisEnBase(tid);
    const egal2 = await colisEnBase(tid);
    await lier(ancien.id, aid, new Date('2026-01-01T10:00:00.000Z'));
    await lier(recent.id, aid, new Date('2026-03-01T10:00:00.000Z'));
    const memeDate = new Date('2026-02-01T10:00:00.000Z');
    await lier(egal1.id, aid, memeDate);
    await lier(egal2.id, aid, memeDate);
    const [h1, h2] = [egal1.id, egal2.id].sort().reverse();
    const ids = (await get('/client/colis', a.jetonAcces))
      .json()
      .elements.map((e: { id: string }) => e.id);
    expect(ids).toEqual([recent.id, h1, h2, ancien.id]);
  });

  it('pagine avec page et parPage', async () => {
    const { tid, a, aid } = await contexte();
    for (let i = 0; i < 5; i++) {
      const c = await colisEnBase(tid);
      await lier(c.id, aid, new Date(Date.UTC(2026, 0, 1 + i)));
    }
    const res = await get('/client/colis?page=2&parPage=2', a.jetonAcces);
    expect(res.statusCode).toBe(200);
    const corps = res.json();
    expect(corps).toMatchObject({ total: 5, page: 2, parPage: 2 });
    expect(corps.elements).toHaveLength(2);
  });

  it('accepte parPage=100 et page=1', async () => {
    const { a } = await contexte();
    const res = await get('/client/colis?page=1&parPage=100', a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ elements: [], total: 0, page: 1, parPage: 100 });
  });

  it.each(['parPage=0', 'parPage=101', 'page=0'])('refuse %s avec 400', async (q) => {
    const { a } = await contexte();
    expect((await get(`/client/colis?${q}`, a.jetonAcces)).statusCode).toBe(400);
  });

  it('isolation : ne contient ni les colis d’un autre client ni les colis non rattachés', async () => {
    const { tid, a, aid, bid } = await contexte();
    const mien = await colisEnBase(tid);
    const autrui = await colisEnBase(tid, { telephoneClient: TEL_B });
    const nonRattache = await colisEnBase(tid); // au téléphone du client A, sans lien
    await lier(mien.id, aid);
    await lier(autrui.id, bid);
    const res = await get('/client/colis', a.jetonAcces);
    expect(res.statusCode).toBe(200);
    const ids = res.json().elements.map((e: { id: string }) => e.id);
    expect(ids).toEqual([mien.id]);
    expect(ids).not.toContain(autrui.id);
    expect(ids).not.toContain(nonRattache.id);
    expect(res.json().total).toBe(1);
  });
});

describe('critère 2 : détail, historique et reports', () => {
  it('détail : même forme qu’un élément de liste', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid);
    await lier(c.id, aid);
    const liste = (await get('/client/colis', a.jetonAcces)).json().elements[0];
    const res = await get(`/client/colis/${c.id}`, a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(liste);
    expect(res.json().entrepriseTransitaire).toBe('Fret Express');
    for (const champ of INTERDITS) expect(res.json()).not.toHaveProperty(champ);
  });

  it('historique : statuts chronologiques, sans auteur', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid);
    await lier(c.id, aid);
    await prisma.evenementStatut.create({
      data: {
        colisId: c.id,
        statut: 'EXPEDIE',
        date: new Date('2026-02-02T10:00:00.000Z'),
        auteurId: tid,
      },
    });
    await prisma.evenementStatut.create({
      data: {
        colisId: c.id,
        statut: 'RECU_EN_CHINE',
        date: new Date('2026-02-01T10:00:00.000Z'),
        auteurId: tid,
      },
    });
    const res = await get(`/client/colis/${c.id}/historique`, a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { statut: 'RECU_EN_CHINE', date: '2026-02-01T10:00:00.000Z' },
      { statut: 'EXPEDIE', date: '2026-02-02T10:00:00.000Z' },
    ]);
  });

  it('reports : chronologiques, dates de jour AAAA-MM-JJ, sans auteur', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid);
    await lier(c.id, aid);
    await prisma.reportDate.create({
      data: {
        colisId: c.id,
        ancienneDate: enDate('2026-05-10'),
        nouvelleDate: enDate('2026-05-20'),
        raison: 'Second report',
        date: new Date('2026-05-02T10:00:00.000Z'),
        auteurId: tid,
      },
    });
    await prisma.reportDate.create({
      data: {
        colisId: c.id,
        ancienneDate: enDate('2026-05-01'),
        nouvelleDate: enDate('2026-05-10'),
        raison: 'Premier report',
        date: new Date('2026-05-01T10:00:00.000Z'),
        auteurId: tid,
      },
    });
    const res = await get(`/client/colis/${c.id}/reports`, a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      {
        ancienneDate: '2026-05-01',
        nouvelleDate: '2026-05-10',
        raison: 'Premier report',
        date: '2026-05-01T10:00:00.000Z',
      },
      {
        ancienneDate: '2026-05-10',
        nouvelleDate: '2026-05-20',
        raison: 'Second report',
        date: '2026-05-02T10:00:00.000Z',
      },
    ]);
  });
});

describe('critère 3 : isolation et rôles', () => {
  const routes: [string, (id: string) => string][] = [
    ['détail', (id) => `/client/colis/${id}`],
    ['historique', (id) => `/client/colis/${id}/historique`],
    ['reports', (id) => `/client/colis/${id}/reports`],
  ];

  describe.each(routes)('%s', (_nom, url) => {
    it('même 404 et même corps : colis d’autrui, non rattaché, UUID inconnu, id non UUID', async () => {
      const { tid, a, aid, bid } = await contexte();
      const mien = await colisEnBase(tid);
      await lier(mien.id, aid);
      const autrui = await colisEnBase(tid, { telephoneClient: TEL_B });
      await lier(autrui.id, bid);
      const nonRattache = await colisEnBase(tid); // au téléphone de A, sans lien
      const reponses = await Promise.all(
        [autrui.id, nonRattache.id, UUID_INCONNU, 'pas-un-uuid'].map((id) =>
          get(url(id), a.jetonAcces),
        ),
      );
      for (const r of reponses) {
        expect(r.statusCode).toBe(404);
        expect(r.json()).toMatchObject({ message: INTROUVABLE });
        expect(r.body).toBe(reponses[0]!.body);
      }
    });

    it('un transitaire reçoit 403', async () => {
      const { t, tid } = await contexte();
      const c = await colisEnBase(tid);
      expect((await get(url(c.id), t.jetonAcces)).statusCode).toBe(403);
    });

    it('sans jeton, 401', async () => {
      const { tid } = await contexte();
      const c = await colisEnBase(tid);
      expect((await get(url(c.id))).statusCode).toBe(401);
    });
  });

  it('liste : un transitaire reçoit 403, sans jeton 401', async () => {
    const { t } = await contexte();
    expect((await get('/client/colis', t.jetonAcces)).statusCode).toBe(403);
    expect((await get('/client/colis')).statusCode).toBe(401);
  });
});

describe('critère 4 : colis livré sans retard', () => {
  it('liste et détail : livré à date passée = pas de retard ; non livré à date passée = retard', async () => {
    const { tid, a, aid } = await contexte();
    const passe = enDate(jourDecale(-6));
    const livre = await colisEnBase(tid, {
      statut: 'LIVRE',
      livreLe: new Date(),
      datePrevueInitiale: passe,
      datePrevueCourante: passe,
    });
    const temoin = await colisEnBase(tid, { datePrevueInitiale: passe, datePrevueCourante: passe });
    await lier(livre.id, aid);
    await lier(temoin.id, aid);

    const liste = (await get('/client/colis', a.jetonAcces)).json().elements as {
      id: string;
      retard: { enRetard: boolean; joursRetard: number };
    }[];
    expect(liste.find((e) => e.id === livre.id)?.retard).toMatchObject({
      enRetard: false,
      joursRetard: 0,
    });
    expect(liste.find((e) => e.id === temoin.id)?.retard).toMatchObject({
      enRetard: true,
      joursRetard: 6,
    });

    const dLivre = await get(`/client/colis/${livre.id}`, a.jetonAcces);
    expect(dLivre.json().retard).toMatchObject({ enRetard: false, joursRetard: 0 });
    const dTemoin = await get(`/client/colis/${temoin.id}`, a.jetonAcces);
    expect(dTemoin.json().retard).toMatchObject({ enRetard: true, joursRetard: 6 });
  });
});
