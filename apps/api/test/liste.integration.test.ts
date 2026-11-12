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

const lister = (requete: string, jeton?: string) =>
  app.inject({
    method: 'GET',
    url: `/transitaire/colis${requete}`,
    headers: avecJeton(jeton),
  });

type Element = {
  id: string;
  codeSuivi: string;
  nomClient: string;
  retard: { enRetard: boolean; joursRetard: number; retardCumuleJours: number };
};
type Liste = { elements: Element[]; total: number; page: number; parPage: number };

const ids = (liste: Liste) => liste.elements.map((e) => e.id);

describe('critère 1 : la liste est filtrable par statut et par mode', () => {
  it('filtre par statut seul', async () => {
    const t = await session(transitaireA);
    const transit = await colisEnBase(t.utilisateur.id, { statut: 'EN_TRANSIT' });
    await colisEnBase(t.utilisateur.id, { statut: 'EXPEDIE' });
    const res = await lister('?statut=EN_TRANSIT', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    const liste = res.json() as Liste;
    expect(ids(liste)).toEqual([transit.id]);
    expect(liste.total).toBe(1);
  });

  it('filtre par mode seul', async () => {
    const t = await session(transitaireA);
    const aerien = await colisEnBase(t.utilisateur.id, { mode: 'AERIEN' });
    await colisEnBase(t.utilisateur.id, { mode: 'MARITIME' });
    const res = await lister('?mode=AERIEN', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([aerien.id]);
  });

  it('combine statut et mode', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, { mode: 'AERIEN', statut: 'DEDOUANE' });
    await colisEnBase(t.utilisateur.id, { mode: 'MARITIME', statut: 'DEDOUANE' });
    await colisEnBase(t.utilisateur.id, { mode: 'AERIEN', statut: 'EXPEDIE' });
    const res = await lister('?statut=DEDOUANE&mode=AERIEN', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    const liste = res.json() as Liste;
    expect(ids(liste)).toEqual([cible.id]);
    expect(liste.total).toBe(1);
  });

  it('renvoie la forme habituelle d’un colis avec le bloc retard', async () => {
    const t = await session(transitaireA);
    const c = await colisEnBase(t.utilisateur.id);
    const res = await lister('', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    const liste = res.json();
    expect(liste).toMatchObject({ total: 1, page: 1, parPage: 20 });
    expect(liste.elements[0]).toMatchObject({
      id: c.id,
      codeSuivi: c.codeSuivi,
      nomClient: 'Awa',
      telephoneClient: '+2250700000000',
      mode: 'MARITIME',
      identifiantTransport: null,
      datePrevueInitiale: jourDecale(5),
      datePrevueCourante: jourDecale(5),
      livreLe: null,
      retard: { enRetard: false, joursRetard: 0, retardCumuleJours: 0 },
    });
    expect(typeof liste.elements[0].statut).toBe('string');
    expect(typeof liste.elements[0].creeLe).toBe('string');
  });

  it('les autres réponses de colis (création) contiennent aussi le bloc retard', async () => {
    const t = await session(transitaireA);
    const res = await app.inject({
      method: 'POST',
      url: '/transitaire/colis',
      headers: avecJeton(t.jetonAcces),
      payload: {
        nomClient: 'Awa Traoré',
        telephoneClient: '07 12 34 56 78',
        mode: 'MARITIME',
        identifiantTransport: '227123456',
        datePrevue: jourDecale(10),
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().retard).toEqual({ enRetard: false, joursRetard: 0, retardCumuleJours: 0 });
  });
});

describe('critère 1 : la liste est recherchable par nom, téléphone ou code de suivi', () => {
  it('trouve par nom partiel, sans tenir compte de la casse', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, { nomClient: 'Fatoumata Koné' });
    await colisEnBase(t.utilisateur.id, { nomClient: 'Awa Traoré' });
    const res = await lister('?q=TOUM', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([cible.id]);
  });

  it('trouve par code de suivi partiel saisi en minuscules', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, { codeSuivi: 'ABCD234XYZ' });
    await colisEnBase(t.utilisateur.id, { codeSuivi: 'ZZZZ999888' });
    const res = await lister('?q=cd234x', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([cible.id]);
  });

  it('trouve par téléphone au format local (normalisé en international)', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, { telephoneClient: '+2250712345678' });
    await colisEnBase(t.utilisateur.id, { telephoneClient: '+2250799999999' });
    const res = await lister(`?q=${encodeURIComponent('07 12 34 56 78')}`, t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([cible.id]);
  });

  it('trouve par fin de numéro (6 derniers chiffres)', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, { telephoneClient: '+2250712345678' });
    await colisEnBase(t.utilisateur.id, { telephoneClient: '+2250799999999' });
    const res = await lister('?q=345678', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([cible.id]);
  });

  it('un code de suivi contenant des chiffres ne remonte pas un téléphone qui les contient', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, { codeSuivi: 'K7392Q4RMN' });
    await colisEnBase(t.utilisateur.id, { telephoneClient: '+2250773924000' });
    const res = await lister('?q=K7392Q4RMN', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(ids(res.json())).toEqual([cible.id]);
  });

  it('les jokers % et _ sont cherchés littéralement', async () => {
    const t = await session(transitaireA);
    await colisEnBase(t.utilisateur.id, { nomClient: 'Awa' });
    for (const q of ['_', '%']) {
      const res = await lister(`?q=${encodeURIComponent(q)}`, t.jetonAcces);
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ elements: [], total: 0 });
    }
  });

  it('combine la recherche avec un filtre', async () => {
    const t = await session(transitaireA);
    const cible = await colisEnBase(t.utilisateur.id, {
      nomClient: 'Awa Traoré',
      mode: 'AERIEN',
    });
    await colisEnBase(t.utilisateur.id, { nomClient: 'Awa Koné', mode: 'MARITIME' });
    const res = await lister('?q=awa&mode=AERIEN', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    const liste = res.json() as Liste;
    expect(ids(liste)).toEqual([cible.id]);
    expect(liste.total).toBe(1);
  });

  it('sans correspondance : liste vide et total 0', async () => {
    const t = await session(transitaireA);
    await colisEnBase(t.utilisateur.id);
    const res = await lister('?q=introuvable', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ elements: [], total: 0 });
  });
});

describe('critère 1 : paramètres invalides refusés', () => {
  it('statut inconnu : 400 sur le champ statut', async () => {
    const t = await session(transitaireA);
    const res = await lister('?statut=INCONNU', t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.statut).toBe('string');
  });

  it('parPage = 101 : 400 sur le champ parPage', async () => {
    const t = await session(transitaireA);
    const res = await lister('?parPage=101', t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.parPage).toBe('string');
  });

  it('page démesurée : 400 sur le champ page, jamais une erreur serveur', async () => {
    const t = await session(transitaireA);
    const res = await lister('?page=9007199254740991', t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.page).toBe('string');
  });

  it('page = 0 : 400 sur le champ page', async () => {
    const t = await session(transitaireA);
    const res = await lister('?page=0', t.jetonAcces);
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.page).toBe('string');
  });
});

describe('critère 2 : chaque colis indique son retard et le retard cumulé', () => {
  it('colis en retard : en retard, jours de retard et cumulé depuis la date initiale', async () => {
    const t = await session(transitaireA);
    await colisEnBase(t.utilisateur.id, {
      datePrevueInitiale: enDate(jourDecale(-4)),
      datePrevueCourante: enDate(jourDecale(-4)),
    });
    const liste = (await lister('', t.jetonAcces)).json() as Liste;
    expect(liste.elements[0]!.retard).toEqual({
      enRetard: true,
      joursRetard: 4,
      retardCumuleJours: 4,
    });
  });

  it('colis livré avec date dépassée : pas en retard, retard cumulé figé à la livraison', async () => {
    const t = await session(transitaireA);
    await colisEnBase(t.utilisateur.id, {
      statut: 'LIVRE',
      datePrevueInitiale: enDate(jourDecale(-10)),
      datePrevueCourante: enDate(jourDecale(-10)),
      livreLe: new Date(`${jourDecale(-7)}T12:00:00.000Z`),
    });
    const liste = (await lister('', t.jetonAcces)).json() as Liste;
    expect(liste.elements[0]!.retard).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 3,
    });
  });

  it('colis reporté dans le futur : pas en retard mais retard cumulé positif', async () => {
    const t = await session(transitaireA);
    await colisEnBase(t.utilisateur.id, {
      datePrevueInitiale: enDate(jourDecale(-3)),
      datePrevueCourante: enDate(jourDecale(4)),
    });
    const liste = (await lister('', t.jetonAcces)).json() as Liste;
    expect(liste.elements[0]!.retard).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 7,
    });
  });

  it('colis dans les temps : aucun retard', async () => {
    const t = await session(transitaireA);
    await colisEnBase(t.utilisateur.id);
    const liste = (await lister('', t.jetonAcces)).json() as Liste;
    expect(liste.elements[0]!.retard).toEqual({
      enRetard: false,
      joursRetard: 0,
      retardCumuleJours: 0,
    });
  });
});

describe('critère 3 : seuls les colis du transitaire connecté sont renvoyés', () => {
  it('chacun ne voit que ses colis et le total ne compte que les siens', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colisA = await colisEnBase(a.utilisateur.id);
    await colisEnBase(b.utilisateur.id);
    await colisEnBase(b.utilisateur.id);
    const listeA = (await lister('', a.jetonAcces)).json() as Liste;
    expect(ids(listeA)).toEqual([colisA.id]);
    expect(listeA.total).toBe(1);
    expect((await lister('', b.jetonAcces)).json().total).toBe(2);
  });

  it('rechercher le code exact d’un colis d’un autre transitaire ne renvoie rien', async () => {
    const a = await session(transitaireA);
    const b = await session(transitaireB);
    const colisB = await colisEnBase(b.utilisateur.id);
    const res = await lister(`?q=${colisB.codeSuivi}`, a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ elements: [], total: 0 });
  });

  it('refuse un client (403) et une requête sans jeton (401)', async () => {
    const c = await session(client);
    expect((await lister('', c.jetonAcces)).statusCode).toBe(403);
    expect((await lister('')).statusCode).toBe(401);
  });
});

describe('critère 4 : pagination', () => {
  async function creerColis(transitaireId: string, nombre: number) {
    const crees = [];
    for (let i = 0; i < nombre; i++) {
      crees.push(
        await colisEnBase(transitaireId, {
          creeLe: new Date(Date.UTC(2026, 0, 1, 0, i, 0)),
        }),
      );
    }
    // Ordre attendu : creeLe décroissant
    return crees.reverse().map((c) => c.id);
  }

  it('par défaut : 20 éléments, total 25', async () => {
    const t = await session(transitaireA);
    await creerColis(t.utilisateur.id, 25);
    const liste = (await lister('', t.jetonAcces)).json() as Liste;
    expect(liste.elements).toHaveLength(20);
    expect(liste).toMatchObject({ total: 25, page: 1, parPage: 20 });
  });

  it('page=2 : les 5 éléments restants', async () => {
    const t = await session(transitaireA);
    await creerColis(t.utilisateur.id, 25);
    const liste = (await lister('?page=2', t.jetonAcces)).json() as Liste;
    expect(liste.elements).toHaveLength(5);
    expect(liste).toMatchObject({ total: 25, page: 2, parPage: 20 });
  });

  it('parPage=10&page=3 : 5 éléments', async () => {
    const t = await session(transitaireA);
    await creerColis(t.utilisateur.id, 25);
    const liste = (await lister('?parPage=10&page=3', t.jetonAcces)).json() as Liste;
    expect(liste.elements).toHaveLength(5);
    expect(liste).toMatchObject({ total: 25, page: 3, parPage: 10 });
  });

  it('page au-delà de la dernière : liste vide, total inchangé', async () => {
    const t = await session(transitaireA);
    await creerColis(t.utilisateur.id, 25);
    const res = await lister('?page=9', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ elements: [], total: 25 });
  });

  it('aucun doublon ni omission entre les pages, du plus récent au plus ancien', async () => {
    const t = await session(transitaireA);
    const attendu = await creerColis(t.utilisateur.id, 25);
    const p1 = (await lister('?parPage=10&page=1', t.jetonAcces)).json() as Liste;
    const p2 = (await lister('?parPage=10&page=2', t.jetonAcces)).json() as Liste;
    const p3 = (await lister('?parPage=10&page=3', t.jetonAcces)).json() as Liste;
    expect([...ids(p1), ...ids(p2), ...ids(p3)]).toEqual(attendu);
  });
});
