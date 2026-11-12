import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { reporterDate } from '../src/colis/acces.js';
import { MESSAGE_COLIS_LIVRE, MESSAGE_DATE_PASSEE } from '../src/colis/routes.js';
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

const reporter = (id: string, corps: object, jeton?: string) =>
  app.inject({
    method: 'POST',
    url: `/transitaire/colis/${id}/report`,
    payload: corps,
    headers: avecJeton(jeton),
  });

const UUID_INEXISTANT = '00000000-0000-4000-8000-000000000000';

const compterReports = (colisId: string) => prisma.reportDate.count({ where: { colisId } });

describe('critère 1 : un report enregistre ancienne date, nouvelle date, raison et horodatage', () => {
  it('reporte la date, renvoie le colis formaté et garde la date initiale', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await reporter(
      colis.id,
      { nouvelleDate: jourDecale(12), raison: 'Retard au port' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: colis.id,
      datePrevueInitiale: jourDecale(5),
      datePrevueCourante: jourDecale(12),
    });
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueInitiale).toEqual(enDate(jourDecale(5)));
    expect(enBase.datePrevueCourante).toEqual(enDate(jourDecale(12)));
  });

  it('crée un ReportDate avec ancienne date, nouvelle date, raison, auteur et horodatage récent', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const avant = new Date();
    await reporter(
      colis.id,
      { nouvelleDate: jourDecale(12), raison: '  Retard au port  ' },
      t.jetonAcces,
    );
    const apres = new Date();
    const reports = await prisma.reportDate.findMany({ where: { colisId: colis.id } });
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      ancienneDate: enDate(jourDecale(5)),
      nouvelleDate: enDate(jourDecale(12)),
      raison: 'Retard au port',
      auteurId: t.utilisateur.id,
    });
    expect(reports[0]!.date.getTime()).toBeGreaterThanOrEqual(avant.getTime() - 1000);
    expect(reports[0]!.date.getTime()).toBeLessThanOrEqual(apres.getTime() + 1000);
  });

  it('un second report prend la date courante comme ancienne date, la date initiale ne bouge pas', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    await reporter(
      colis.id,
      { nouvelleDate: jourDecale(12), raison: 'Premier retard' },
      t.jetonAcces,
    );
    await reporter(
      colis.id,
      { nouvelleDate: jourDecale(20), raison: 'Second retard' },
      t.jetonAcces,
    );
    const reports = await prisma.reportDate.findMany({
      where: { colisId: colis.id },
      orderBy: { date: 'asc' },
    });
    expect(reports.map((r) => [r.ancienneDate, r.nouvelleDate])).toEqual([
      [enDate(jourDecale(5)), enDate(jourDecale(12))],
      [enDate(jourDecale(12)), enDate(jourDecale(20))],
    ]);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueInitiale).toEqual(enDate(jourDecale(5)));
    expect(enBase.datePrevueCourante).toEqual(enDate(jourDecale(20)));
  });

  it('remet retardNotifieLe à null quand la nouvelle date est dans le futur', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, {
      datePrevueInitiale: enDate(jourDecale(-3)),
      datePrevueCourante: enDate(jourDecale(-3)),
      retardNotifieLe: new Date(),
    });
    const res = await reporter(
      colis.id,
      { nouvelleDate: jourDecale(7), raison: 'Nouvelle échéance' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(200);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.retardNotifieLe).toBeNull();
  });
});

describe('critère 2 : un report sans raison est refusé', () => {
  it.each([
    ['absente', undefined],
    ['vide', ''],
    ['faite d’espaces', '   '],
  ])('refuse une raison %s (400, champ raison) et ne change rien', async (_nom, raison) => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await reporter(colis.id, { nouvelleDate: jourDecale(12), raison }, t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.raison).toBe('string');
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueCourante).toEqual(enDate(jourDecale(5)));
    expect(await compterReports(colis.id)).toBe(0);
  });

  it('refuse une nouvelle date au format invalide (400, champ nouvelleDate)', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await reporter(
      colis.id,
      { nouvelleDate: '12/12/2026', raison: 'Retard' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.nouvelleDate).toBe('string');
    expect(await compterReports(colis.id)).toBe(0);
  });

  it('refuse une nouvelle date dans le passé avec le même message que la création', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await reporter(
      colis.id,
      { nouvelleDate: jourDecale(-1), raison: 'Retard' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().champs.nouvelleDate).toBe(MESSAGE_DATE_PASSEE);
    expect(await compterReports(colis.id)).toBe(0);
  });

  it('refuse une nouvelle date identique à la date courante (400, champ nouvelleDate)', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await reporter(
      colis.id,
      { nouvelleDate: jourDecale(5), raison: 'Retard' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.nouvelleDate).toBe('string');
    expect(await compterReports(colis.id)).toBe(0);
  });
});

describe('critère 3 : avancer la date est autorisé et enregistré de la même façon', () => {
  it('avance la date à demain et enregistre le ReportDate', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, {
      datePrevueInitiale: enDate(jourDecale(4)),
      datePrevueCourante: enDate(jourDecale(4)),
    });
    const res = await reporter(
      colis.id,
      { nouvelleDate: jourDecale(1), raison: 'Vol avancé' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      datePrevueInitiale: jourDecale(4),
      datePrevueCourante: jourDecale(1),
    });
    const reports = await prisma.reportDate.findMany({ where: { colisId: colis.id } });
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({
      ancienneDate: enDate(jourDecale(4)),
      nouvelleDate: enDate(jourDecale(1)),
      raison: 'Vol avancé',
      auteurId: t.utilisateur.id,
    });
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueInitiale).toEqual(enDate(jourDecale(4)));
  });
});

describe('critère 4 : colis livré et isolation entre transitaires', () => {
  it('refuse le report d’un colis livré avec le message dédié (409) et ne change rien', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, { statut: 'LIVRE', livreLe: new Date() });
    const res = await reporter(
      colis.id,
      { nouvelleDate: jourDecale(12), raison: 'Retard' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe(MESSAGE_COLIS_LIVRE);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueCourante).toEqual(enDate(jourDecale(5)));
    expect(await compterReports(colis.id)).toBe(0);
  });

  it('le colis d’un autre transitaire est introuvable, identique à un id inexistant, et reste intact', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colis = await colisEnBase(a.utilisateur.id);
    const corps = { nouvelleDate: jourDecale(12), raison: 'Retard' };
    const inconnu = await reporter(UUID_INEXISTANT, corps, b.jetonAcces);
    const res = await reporter(colis.id, corps, b.jetonAcces);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual(inconnu.json());
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueCourante).toEqual(enDate(jourDecale(5)));
    expect(await compterReports(colis.id)).toBe(0);
  });

  it('renvoie 404 pour un id qui n’est pas un UUID', async () => {
    const t = await session(transitaireA);
    const res = await reporter(
      'pas-un-uuid',
      { nouvelleDate: jourDecale(12), raison: 'Retard' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(404);
  });

  it('refuse un client (403) et une requête sans jeton (401)', async () => {
    const t = await session(transitaireA);
    const c = await session(client);
    const colis = await colisEnBase(t.utilisateur.id);
    const corps = { nouvelleDate: jourDecale(12), raison: 'Retard' };
    expect((await reporter(colis.id, corps, c.jetonAcces)).statusCode).toBe(403);
    expect((await reporter(colis.id, corps)).statusCode).toBe(401);
    expect(await compterReports(colis.id)).toBe(0);
  });
});

/** Lie les méthodes au délégué d’origine, pour un Proxy qui n’en intercepte qu’une. */
function lier<T extends object>(cible: T, cle: string | symbol) {
  const valeur = Reflect.get(cible, cle) as unknown;
  return typeof valeur === 'function'
    ? (valeur as (...a: unknown[]) => unknown).bind(cible)
    : valeur;
}

describe('robustesse du report', () => {
  it('conflit : si la date change entre la lecture et l’écriture, rien n’est écrit', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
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
                        data: { datePrevueCourante: enDate(jourDecale(9)) },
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

    const resultat = await reporterDate(
      prismaInstrumente,
      t.utilisateur.id,
      colis.id,
      jourDecale(12),
      'Retard',
    );
    expect(resultat).toEqual({ type: 'conflit' });
    expect(await compterReports(colis.id)).toBe(0);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueCourante).toEqual(enDate(jourDecale(9)));
  });
});
