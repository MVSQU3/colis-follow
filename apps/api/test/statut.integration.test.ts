import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { changerStatut } from '../src/colis/acces.js';
import { MESSAGE_COLIS_LIVRE } from '../src/colis/routes.js';
import { fermerPrisma, prisma } from '../src/db/client.js';
import type { PrismaClient } from '../src/generated/prisma/client.js';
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
const client = {
  nom: 'Awa Traoré',
  telephone: '07 12 34 56 78',
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};

async function session(corps: object) {
  const res = await app.inject({ method: 'POST', url: '/auth/inscription', payload: corps });
  return res.json() as { utilisateur: { id: string }; jetonAcces: string };
}

const avecJeton = (jeton?: string) => (jeton ? { authorization: `Bearer ${jeton}` } : {});

const demain = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

async function colisEnBase(transitaireId: string, extra: Record<string, unknown> = {}) {
  return prisma.colis.create({
    data: {
      codeSuivi: `CODE${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      transitaireId,
      nomClient: 'Awa',
      telephoneClient: '+2250700000000',
      mode: 'MARITIME',
      identifiantTransport: null,
      datePrevueInitiale: new Date(`${demain()}T00:00:00.000Z`),
      datePrevueCourante: new Date(`${demain()}T00:00:00.000Z`),
      ...extra,
    },
  });
}

const changer = (id: string, corps: object, jeton?: string) =>
  app.inject({
    method: 'POST',
    url: `/transitaire/colis/${id}/statut`,
    payload: corps,
    headers: avecJeton(jeton),
  });

const historique = (id: string, jeton?: string) =>
  app.inject({
    method: 'GET',
    url: `/transitaire/colis/${id}/historique`,
    headers: avecJeton(jeton),
  });

const UUID_INEXISTANT = '00000000-0000-4000-8000-000000000000';

const compterEvenements = (colisId: string) => prisma.evenementStatut.count({ where: { colisId } });

describe('critère 1 : horodatage et auteur dans l’historique', () => {
  it('passe au statut suivant, met à jour le colis et renvoie le colis formaté', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await changer(colis.id, { statut: 'EXPEDIE' }, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: colis.id,
      statut: 'EXPEDIE',
      datePrevueCourante: demain(),
      datePrevueInitiale: demain(),
    });
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.statut).toBe('EXPEDIE');
  });

  it('enregistre un événement horodaté avec le nouveau statut et l’auteur', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const avant = new Date();
    await changer(colis.id, { statut: 'EXPEDIE' }, t.jetonAcces);
    const apres = new Date();
    const evenements = await prisma.evenementStatut.findMany({ where: { colisId: colis.id } });
    expect(evenements).toHaveLength(1);
    expect(evenements[0]).toMatchObject({ statut: 'EXPEDIE', auteurId: t.utilisateur.id });
    expect(evenements[0]!.date.getTime()).toBeGreaterThanOrEqual(avant.getTime() - 1000);
    expect(evenements[0]!.date.getTime()).toBeLessThanOrEqual(apres.getTime() + 1000);
  });

  it('renvoie l’historique trié par date avec l’auteur réduit à id et nom', async () => {
    const t = await session(transitaireA);
    const creation = await app.inject({
      method: 'POST',
      url: '/transitaire/colis',
      headers: avecJeton(t.jetonAcces),
      payload: {
        nomClient: 'Awa Traoré',
        telephoneClient: '07 12 34 56 78',
        mode: 'MARITIME',
        identifiantTransport: '227123456',
        datePrevue: demain(),
      },
    });
    const id = creation.json().id as string;
    await changer(id, { statut: 'EXPEDIE' }, t.jetonAcces);
    await changer(id, { statut: 'EN_TRANSIT' }, t.jetonAcces);
    const res = await historique(id, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    const lignes = res.json() as {
      statut: string;
      date: string;
      auteur: Record<string, unknown>;
    }[];
    expect(lignes.map((l) => l.statut)).toEqual(['RECU_EN_CHINE', 'EXPEDIE', 'EN_TRANSIT']);
    for (const l of lignes) {
      expect(Number.isNaN(Date.parse(l.date))).toBe(false);
      expect(Object.keys(l.auteur).sort()).toEqual(['id', 'nom']);
      expect(l.auteur).toEqual({ id: t.utilisateur.id, nom: 'Moussa Diallo' });
    }
    const dates = lignes.map((l) => Date.parse(l.date));
    expect([...dates].sort((a, b) => a - b)).toEqual(dates);
  });
});

describe('critère 2 : saut ou retour arrière exige une confirmation', () => {
  it.each([
    ['un saut en avant', 'RECU_EN_CHINE', 'EN_TRANSIT'],
    ['un retour en arrière', 'EN_TRANSIT', 'EXPEDIE'],
  ] as const)(
    'refuse %s sans confirmation (409) et ne change rien',
    async (_nom, depart, cible) => {
      const t = await session(transitaireA);
      const colis = await colisEnBase(t.utilisateur.id, { statut: depart });
      const res = await changer(colis.id, { statut: cible }, t.jetonAcces);
      expect(res.statusCode).toBe(409);
      const corps = res.json();
      expect(typeof corps.message).toBe('string');
      expect(typeof corps.champs.confirmation).toBe('string');
      const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
      expect(enBase.statut).toBe(depart);
      expect(await compterEvenements(colis.id)).toBe(0);
    },
  );

  it.each([
    ['un saut en avant', 'RECU_EN_CHINE', 'EN_TRANSIT'],
    ['un retour en arrière', 'EN_TRANSIT', 'EXPEDIE'],
  ] as const)(
    'accepte %s avec confirmation et ajoute un événement',
    async (_nom, depart, cible) => {
      const t = await session(transitaireA);
      const colis = await colisEnBase(t.utilisateur.id, { statut: depart });
      const res = await changer(colis.id, { statut: cible, confirmation: true }, t.jetonAcces);
      expect(res.statusCode).toBe(200);
      expect(res.json().statut).toBe(cible);
      const evenements = await prisma.evenementStatut.findMany({ where: { colisId: colis.id } });
      expect(evenements).toHaveLength(1);
      expect(evenements[0]).toMatchObject({ statut: cible, auteurId: t.utilisateur.id });
    },
  );

  it('refuse un changement vers le statut actuel (400, champ statut)', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await changer(
      colis.id,
      { statut: 'RECU_EN_CHINE', confirmation: true },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.statut).toBe('string');
    expect(await compterEvenements(colis.id)).toBe(0);
  });

  it('refuse un statut invalide (400, champ statut)', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await changer(colis.id, { statut: 'INCONNU' }, t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.statut).toBe('string');
    expect(await compterEvenements(colis.id)).toBe(0);
  });

  it('renseigne la date de livraison au passage à Livré', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, { statut: 'PRET_A_RETIRER' });
    const avant = new Date();
    const res = await changer(colis.id, { statut: 'LIVRE' }, t.jetonAcces);
    const apres = new Date();
    expect(res.statusCode).toBe(200);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.livreLe).not.toBeNull();
    expect(enBase.livreLe!.getTime()).toBeGreaterThanOrEqual(avant.getTime() - 1000);
    expect(enBase.livreLe!.getTime()).toBeLessThanOrEqual(apres.getTime() + 1000);
  });

  it('deux changements simultanés vers le même statut ne produisent qu’un seul événement', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const reponses = await Promise.all([
      changer(colis.id, { statut: 'EXPEDIE' }, t.jetonAcces),
      changer(colis.id, { statut: 'EXPEDIE' }, t.jetonAcces),
    ]);
    expect(reponses.filter((r) => r.statusCode === 200)).toHaveLength(1);
    // Croisées : 409 (le statut a changé entre-temps) ; sérialisées : 400 (déjà à ce statut).
    const autre = reponses.find((r) => r.statusCode !== 200)!;
    expect([400, 409]).toContain(autre.statusCode);
    const evenements = await prisma.evenementStatut.findMany({
      where: { colisId: colis.id, statut: 'EXPEDIE' },
    });
    expect(evenements).toHaveLength(1);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.statut).toBe('EXPEDIE');
  });
});

describe('critère 3 : un colis livré n’est plus modifiable', () => {
  it('refuse tout changement, même confirmé, avec le message dédié (409)', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, { statut: 'LIVRE', livreLe: new Date() });
    const res = await changer(
      colis.id,
      { statut: 'PRET_A_RETIRER', confirmation: true },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe(MESSAGE_COLIS_LIVRE);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.statut).toBe('LIVRE');
    expect(await compterEvenements(colis.id)).toBe(0);
  });
});

describe('critère 4 : isolation entre transitaires', () => {
  it('le colis d’un autre transitaire est introuvable, identique à un id inexistant, et reste intact', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colis = await colisEnBase(a.utilisateur.id);
    const inconnu = await changer(UUID_INEXISTANT, { statut: 'EXPEDIE' }, b.jetonAcces);
    const res = await changer(colis.id, { statut: 'EXPEDIE' }, b.jetonAcces);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(inconnu.json());
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.statut).toBe('RECU_EN_CHINE');
    expect(await compterEvenements(colis.id)).toBe(0);
  });

  it('l’historique d’un autre transitaire est introuvable, identique à un id inexistant', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colis = await colisEnBase(a.utilisateur.id);
    const inconnu = await historique(UUID_INEXISTANT, b.jetonAcces);
    const res = await historique(colis.id, b.jetonAcces);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(inconnu.json());
  });

  it('renvoie 404 pour un id qui n’est pas un UUID', async () => {
    const t = await session(transitaireA);
    expect((await changer('pas-un-uuid', { statut: 'EXPEDIE' }, t.jetonAcces)).statusCode).toBe(
      404,
    );
    expect((await historique('pas-un-uuid', t.jetonAcces)).statusCode).toBe(404);
  });

  it('refuse un client (403) et une requête sans jeton (401)', async () => {
    const t = await session(transitaireA);
    const c = await session(client);
    const colis = await colisEnBase(t.utilisateur.id);
    expect((await changer(colis.id, { statut: 'EXPEDIE' }, c.jetonAcces)).statusCode).toBe(403);
    expect((await historique(colis.id, c.jetonAcces)).statusCode).toBe(403);
    expect((await changer(colis.id, { statut: 'EXPEDIE' })).statusCode).toBe(401);
    expect((await historique(colis.id)).statusCode).toBe(401);
    expect(await compterEvenements(colis.id)).toBe(0);
  });
});

/** Lie les méthodes au délégué d'origine, pour un Proxy qui n'en intercepte qu'une. */
function lier<T extends object>(cible: T, cle: string | symbol) {
  const valeur = Reflect.get(cible, cle) as unknown;
  return typeof valeur === 'function'
    ? (valeur as (...a: unknown[]) => unknown).bind(cible)
    : valeur;
}

describe('robustesse de l’historique', () => {
  it('conflit : si le statut change entre la lecture et l’écriture, rien n’est écrit', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    // Transaction instrumentée : une autre écriture change le statut juste avant l'updateMany.
    const prismaInstrumente = {
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        prisma.$transaction((tx) =>
          fn(
            new Proxy(tx, {
              get(cibleTx, cleTx) {
                if (cleTx !== 'colis') return lier(cibleTx, cleTx);
                return new Proxy(cibleTx.colis, {
                  get(delegue, cle) {
                    if (cle !== 'updateMany') return lier(delegue, cle);
                    return async (args: Parameters<typeof delegue.updateMany>[0]) => {
                      await prisma.colis.update({
                        where: { id: colis.id },
                        data: { statut: 'EXPEDIE' },
                      });
                      return delegue.updateMany(args);
                    };
                  },
                });
              },
            }),
          ),
        ),
    } as unknown as PrismaClient;

    const resultat = await changerStatut(
      prismaInstrumente,
      t.utilisateur.id,
      colis.id,
      'EXPEDIE',
      false,
    );
    expect(resultat).toEqual({ type: 'conflit' });
    const evenements = await prisma.evenementStatut.findMany({ where: { colisId: colis.id } });
    expect(evenements).toHaveLength(0);
  });

  it('l’horodatage reste strictement croissant même si le dernier événement est daté plus tard', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    // Écart d'horloge simulé : l'événement initial est daté 5 s dans le futur.
    const futur = new Date(Date.now() + 5000);
    await prisma.evenementStatut.create({
      data: { colisId: colis.id, statut: 'RECU_EN_CHINE', auteurId: t.utilisateur.id, date: futur },
    });

    const res = await changer(colis.id, { statut: 'EXPEDIE' }, t.jetonAcces);
    expect(res.statusCode).toBe(200);

    const h = await historique(colis.id, t.jetonAcces);
    const liste = h.json() as { statut: string; date: string }[];
    expect(liste.map((e) => e.statut)).toEqual(['RECU_EN_CHINE', 'EXPEDIE']);
    expect(new Date(liste[1]!.date).getTime()).toBeGreaterThan(futur.getTime());
  });
});
