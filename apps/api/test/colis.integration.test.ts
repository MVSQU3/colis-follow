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
const client = {
  nom: 'Awa Traoré',
  telephone: '07 12 34 56 78',
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};

const inscrire = (corps: object) =>
  app.inject({ method: 'POST', url: '/auth/inscription', payload: corps });

async function session(corps: object) {
  return (await inscrire(corps)).json() as { utilisateur: { id: string }; jetonAcces: string };
}

const avecJeton = (jeton?: string) => (jeton ? { authorization: `Bearer ${jeton}` } : {});

const creer = (corps: object, jeton?: string) =>
  app.inject({
    method: 'POST',
    url: '/transitaire/colis',
    payload: corps,
    headers: avecJeton(jeton),
  });

const modifier = (id: string, corps: object, jeton?: string) =>
  app.inject({
    method: 'PATCH',
    url: `/transitaire/colis/${id}`,
    payload: corps,
    headers: avecJeton(jeton),
  });

function jourUtc(decalageJours: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + decalageJours);
  return d.toISOString().slice(0, 10);
}
const demain = () => jourUtc(1);
const hier = () => jourUtc(-1);
const aujourdhui = () => jourUtc(0);

const colisValide = () => ({
  nomClient: 'Awa Traoré',
  telephoneClient: '07 12 34 56 78',
  mode: 'MARITIME',
  identifiantTransport: '227123456',
  datePrevue: demain(),
});

const ALPHABET = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{10}$/;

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

describe('critère 1 : création avec champs valides', () => {
  it('renvoie 201 avec le colis, un code de suivi et le statut Reçu en Chine', async () => {
    const t = await session(transitaireA);
    const res = await creer(colisValide(), t.jetonAcces);
    expect(res.statusCode).toBe(201);
    const colis = res.json();
    expect(colis).toMatchObject({
      nomClient: 'Awa Traoré',
      telephoneClient: '+2250712345678',
      mode: 'MARITIME',
      identifiantTransport: '227123456',
      statut: 'RECU_EN_CHINE',
    });
    expect(colis.codeSuivi).toMatch(ALPHABET);
    expect(typeof colis.id).toBe('string');
    expect(typeof colis.creeLe).toBe('string');
  });

  it('enregistre le colis et un premier événement d’historique dans la même création', async () => {
    const t = await session(transitaireA);
    const colis = (await creer(colisValide(), t.jetonAcces)).json();
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.codeSuivi).toBe(colis.codeSuivi);
    expect(enBase.statut).toBe('RECU_EN_CHINE');
    const evenements = await prisma.evenementStatut.findMany({ where: { colisId: colis.id } });
    expect(evenements).toHaveLength(1);
    expect(evenements[0]).toMatchObject({ statut: 'RECU_EN_CHINE', auteurId: t.utilisateur.id });
  });

  it('attribue des codes de suivi différents à deux colis', async () => {
    const t = await session(transitaireA);
    const a = (await creer(colisValide(), t.jetonAcces)).json();
    const b = (await creer(colisValide(), t.jetonAcces)).json();
    expect(a.codeSuivi).not.toBe(b.codeSuivi);
  });

  it('le colis appartient au transitaire du jeton, un transitaireId du corps est ignoré', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const res = await creer({ ...colisValide(), transitaireId: b.utilisateur.id }, a.jetonAcces);
    expect(res.statusCode).toBe(201);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: res.json().id } });
    expect(enBase.transitaireId).toBe(a.utilisateur.id);
  });

  it('stocke le téléphone du client normalisé', async () => {
    const t = await session(transitaireA);
    const colis = (await creer(colisValide(), t.jetonAcces)).json();
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.telephoneClient).toBe('+2250712345678');
  });

  it('accepte le mode aérien', async () => {
    const t = await session(transitaireA);
    const res = await creer(
      { ...colisValide(), mode: 'AERIEN', identifiantTransport: 'AF123' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(201);
    expect(res.json().mode).toBe('AERIEN');
  });
});

describe('critère 2 : la date prévue devient date initiale et date courante', () => {
  it('renvoie la date saisie comme date initiale et date courante', async () => {
    const t = await session(transitaireA);
    const date = jourUtc(30);
    const res = await creer({ ...colisValide(), datePrevue: date }, t.jetonAcces);
    expect(res.statusCode).toBe(201);
    expect(res.json().datePrevueInitiale).toBe(date);
    expect(res.json().datePrevueCourante).toBe(date);
  });

  it('enregistre les deux dates identiques en base', async () => {
    const t = await session(transitaireA);
    const date = jourUtc(30);
    const colis = (await creer({ ...colisValide(), datePrevue: date }, t.jetonAcces)).json();
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.datePrevueInitiale.toISOString().slice(0, 10)).toBe(date);
    expect(enBase.datePrevueCourante.toISOString().slice(0, 10)).toBe(date);
  });
});

describe('critère 3 : champ manquant ou date dans le passé refusés', () => {
  it.each(['nomClient', 'telephoneClient', 'mode', 'datePrevue'])(
    'refuse (400) l’absence de %s, désigné dans champs, sans rien créer',
    async (champ) => {
      const t = await session(transitaireA);
      const corps: Record<string, unknown> = colisValide();
      delete corps[champ];
      const res = await creer(corps, t.jetonAcces);
      expect(res.statusCode).toBe(400);
      expect(typeof res.json().message).toBe('string');
      expect(res.json().champs).toHaveProperty(champ);
      expect(await prisma.colis.count()).toBe(0);
      expect(await prisma.evenementStatut.count()).toBe(0);
    },
  );

  it('refuse (400) une date prévue passée avec champs.datePrevue, sans rien créer', async () => {
    const t = await session(transitaireA);
    const res = await creer({ ...colisValide(), datePrevue: hier() }, t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(res.json().champs).toHaveProperty('datePrevue');
    expect(await prisma.colis.count()).toBe(0);
  });

  it('accepte une date prévue égale au jour courant', async () => {
    const t = await session(transitaireA);
    const res = await creer({ ...colisValide(), datePrevue: aujourdhui() }, t.jetonAcces);
    expect(res.statusCode).toBe(201);
  });

  it.each(['2026-02-30', '11/12/2026'])(
    'refuse (400) la date invalide « %s »',
    async (datePrevue) => {
      const t = await session(transitaireA);
      const res = await creer({ ...colisValide(), datePrevue }, t.jetonAcces);
      expect(res.statusCode).toBe(400);
      expect(res.json().champs).toHaveProperty('datePrevue');
    },
  );

  it('refuse (400) un nom vide et un téléphone invalide, chacun dans champs', async () => {
    const t = await session(transitaireA);
    const res = await creer(
      { ...colisValide(), nomClient: '  ', telephoneClient: '123' },
      t.jetonAcces,
    );
    expect(res.statusCode).toBe(400);
    expect(res.json().champs).toHaveProperty('nomClient');
    expect(res.json().champs).toHaveProperty('telephoneClient');
  });
});

describe('critère 4 : identifiant navire ou vol vide à la création, modifiable ensuite', () => {
  it('crée le colis sans identifiant (absent) : identifiantTransport vaut null', async () => {
    const t = await session(transitaireA);
    const corps: Record<string, unknown> = colisValide();
    delete corps.identifiantTransport;
    const res = await creer(corps, t.jetonAcces);
    expect(res.statusCode).toBe(201);
    expect(res.json().identifiantTransport).toBeNull();
  });

  it('crée le colis avec un identifiant vide : stocké à null', async () => {
    const t = await session(transitaireA);
    const res = await creer({ ...colisValide(), identifiantTransport: '' }, t.jetonAcces);
    expect(res.statusCode).toBe(201);
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: res.json().id } });
    expect(enBase.identifiantTransport).toBeNull();
  });

  it('permet de renseigner l’identifiant plus tard (PATCH 200) sans toucher dates ni statut', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    const res = await modifier(colis.id, { identifiantTransport: '227123456' }, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      id: colis.id,
      codeSuivi: colis.codeSuivi,
      identifiantTransport: '227123456',
      statut: 'RECU_EN_CHINE',
      datePrevueInitiale: demain(),
      datePrevueCourante: demain(),
    });
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.identifiantTransport).toBe('227123456');
    expect(enBase.datePrevueInitiale).toEqual(colis.datePrevueInitiale);
    expect(enBase.datePrevueCourante).toEqual(colis.datePrevueCourante);
  });

  it('permet de remplacer puis d’effacer l’identifiant (chaîne vide → null)', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, { identifiantTransport: 'ANCIEN' });
    expect(
      (await modifier(colis.id, { identifiantTransport: 'NOUVEAU' }, t.jetonAcces)).json()
        .identifiantTransport,
    ).toBe('NOUVEAU');
    const res = await modifier(colis.id, { identifiantTransport: '' }, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json().identifiantTransport).toBeNull();
  });

  it('refuse (400) un corps sans identifiantTransport ou trop long', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id);
    expect((await modifier(colis.id, {}, t.jetonAcces)).statusCode).toBe(400);
    expect(
      (await modifier(colis.id, { identifiantTransport: 'a'.repeat(101) }, t.jetonAcces))
        .statusCode,
    ).toBe(400);
  });

  it('refuse (409) la modification d’un colis Livré, sans le changer', async () => {
    const t = await session(transitaireA);
    const colis = await colisEnBase(t.utilisateur.id, {
      statut: 'LIVRE',
      livreLe: new Date(),
      identifiantTransport: 'ANCIEN',
    });
    const res = await modifier(colis.id, { identifiantTransport: 'NOUVEAU' }, t.jetonAcces);
    expect(res.statusCode).toBe(409);
    expect(typeof res.json().message).toBe('string');
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.identifiantTransport).toBe('ANCIEN');
  });

  it('renvoie 404 pour un id inexistant ou qui n’est pas un UUID', async () => {
    const t = await session(transitaireA);
    const inexistant = await modifier(
      '00000000-0000-4000-8000-000000000000',
      { identifiantTransport: 'X' },
      t.jetonAcces,
    );
    expect(inexistant.statusCode).toBe(404);
    expect(typeof inexistant.json().message).toBe('string');
    expect(
      (await modifier('pas-un-uuid', { identifiantTransport: 'X' }, t.jetonAcces)).statusCode,
    ).toBe(404);
  });
});

describe('isolation', () => {
  it('POST sans jeton : 401 ; avec un jeton CLIENT : 403 ; rien n’est créé', async () => {
    const c = await session(client);
    expect((await creer(colisValide())).statusCode).toBe(401);
    const res = await creer(colisValide(), c.jetonAcces);
    expect(res.statusCode).toBe(403);
    expect(typeof res.json().message).toBe('string');
    expect(await prisma.colis.count()).toBe(0);
  });

  it('PATCH sans jeton : 401 ; avec un jeton CLIENT : 403', async () => {
    const t = await session(transitaireA);
    const c = await session(client);
    const colis = await colisEnBase(t.utilisateur.id);
    expect((await modifier(colis.id, { identifiantTransport: 'X' })).statusCode).toBe(401);
    expect((await modifier(colis.id, { identifiantTransport: 'X' }, c.jetonAcces)).statusCode).toBe(
      403,
    );
  });

  it('un transitaire ne peut pas modifier le colis d’un autre : 404 et colis inchangé', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colis = await colisEnBase(a.utilisateur.id, { identifiantTransport: 'ORIGINE' });
    const res = await modifier(colis.id, { identifiantTransport: 'PIRATE' }, b.jetonAcces);
    expect(res.statusCode).toBe(404);
    expect(typeof res.json().message).toBe('string');
    const enBase = await prisma.colis.findUniqueOrThrow({ where: { id: colis.id } });
    expect(enBase.identifiantTransport).toBe('ORIGINE');
  });

  it('la réponse 404 pour le colis d’un autre est identique à celle d’un id inexistant', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colis = await colisEnBase(a.utilisateur.id);
    const autre = await modifier(colis.id, { identifiantTransport: 'X' }, b.jetonAcces);
    const inconnu = await modifier(
      '00000000-0000-4000-8000-000000000000',
      { identifiantTransport: 'X' },
      b.jetonAcces,
    );
    expect(autre.statusCode).toBe(404);
    expect(autre.body).toBe(inconnu.body);
  });
});
