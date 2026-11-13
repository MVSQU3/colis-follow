import { randomInt } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { fermerPrisma, prisma } from '../src/db/client.js';
import { effacerEchecs } from '../src/rattachement/blocage.js';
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
const MESSAGE_GENERIQUE = 'Code invalide ou déjà utilisé.';
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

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
const TEL_A = '+2250712345678';
const TEL_B = '+2250544332211';

const inscrire = (corps: object) =>
  app.inject({ method: 'POST', url: '/auth/inscription', payload: corps });

async function session(corps: object) {
  return (await inscrire(corps)).json() as { utilisateur: { id: string }; jetonAcces: string };
}

const avecJeton = (jeton?: string) => (jeton ? { authorization: `Bearer ${jeton}` } : {});

const enAttente = (jeton?: string) =>
  app.inject({ method: 'GET', url: '/client/colis/en-attente', headers: avecJeton(jeton) });

const rattacher = (code: unknown, jeton?: string) =>
  app.inject({
    method: 'POST',
    url: '/client/colis/rattachement',
    payload: { code },
    headers: avecJeton(jeton),
  });

function codeAleatoire(): string {
  let code = '';
  for (let i = 0; i < 10; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

function demain(): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

async function colisEnBase(transitaireId: string, extra: Record<string, unknown> = {}) {
  return prisma.colis.create({
    data: {
      codeSuivi: codeAleatoire(),
      transitaireId,
      nomClient: 'Awa',
      telephoneClient: TEL_A,
      mode: 'MARITIME',
      identifiantTransport: null,
      datePrevueInitiale: demain(),
      datePrevueCourante: demain(),
      ...extra,
    },
  });
}

async function mettreBloqueJusquA(clientId: string, date: Date) {
  await prisma.$executeRaw`UPDATE "EchecRattachement" SET "bloqueJusquA" = ${date} WHERE "clientId" = ${clientId}`;
}

async function ligneEchecs(clientId: string) {
  const lignes = await prisma.$queryRaw<
    { echecs: number; bloqueJusquA: Date | null }[]
  >`SELECT "echecs", "bloqueJusquA" FROM "EchecRattachement" WHERE "clientId" = ${clientId}`;
  return lignes[0];
}

async function nombreLiens(colisId?: string) {
  return prisma.colisLien.count(colisId ? { where: { colisId } } : undefined);
}

async function contexte() {
  const t = await session(transitaire);
  const a = await session(clientA);
  return { t, a, tid: t.utilisateur.id, aid: a.utilisateur.id };
}

describe('critère 1 : décompte des colis en attente', () => {
  it('compte les colis non rattachés du téléphone du compte', async () => {
    const { tid, a } = await contexte();
    await colisEnBase(tid);
    await colisEnBase(tid);
    const res = await enAttente(a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ nombre: 2 });
  });

  it('inclut tous les statuts', async () => {
    const { tid, a } = await contexte();
    await colisEnBase(tid, { statut: 'LIVRE' });
    await colisEnBase(tid);
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(2);
  });

  it('ne renvoie que la clé nombre, sans aucun détail', async () => {
    const { tid, a } = await contexte();
    await colisEnBase(tid);
    const body = (await enAttente(a.jetonAcces)).json();
    expect(Object.keys(body)).toEqual(['nombre']);
  });

  it('renvoie 0 quand aucun colis ne correspond', async () => {
    const { a } = await contexte();
    const res = await enAttente(a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ nombre: 0 });
  });

  it('exclut les colis déjà rattachés à ce compte', async () => {
    const { tid, a, aid } = await contexte();
    const lie = await colisEnBase(tid);
    await colisEnBase(tid);
    await prisma.colisLien.create({ data: { colisId: lie.id, clientId: aid } });
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(1);
  });

  it('exclut les colis déjà rattachés à un autre compte', async () => {
    const { tid, a } = await contexte();
    const b = await session(clientB);
    const lie = await colisEnBase(tid);
    await prisma.colisLien.create({ data: { colisId: lie.id, clientId: b.utilisateur.id } });
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(0);
  });

  it('exclut les colis d’un autre numéro de téléphone', async () => {
    const { tid, a } = await contexte();
    await colisEnBase(tid, { telephoneClient: TEL_B });
    await colisEnBase(tid);
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(1);
  });

  it('compare les numéros normalisés : inscription "07 12 34 56 78", colis "+225 07 12 34 56 78"', async () => {
    const { tid, a } = await contexte();
    // Le colis est créé via l’API : le téléphone y est normalisé avant stockage.
    const res = await app.inject({
      method: 'POST',
      url: '/transitaire/colis',
      headers: avecJeton(
        (await session({ ...transitaire, telephone: '07 11 22 33 44' })).jetonAcces,
      ),
      payload: {
        nomClient: 'Awa Traoré',
        telephoneClient: '+225 07 12 34 56 78',
        mode: 'MARITIME',
        identifiantTransport: '227123456',
        datePrevue: demain().toISOString().slice(0, 10),
      },
    });
    expect(res.statusCode).toBe(201);
    expect(tid).toBeDefined();
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(1);
  });

  it('baisse après un rattachement réussi', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    await colisEnBase(tid);
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(2);
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(201);
    expect((await enAttente(a.jetonAcces)).json().nombre).toBe(1);
  });
});

describe('critère 2 : rattachement par code valide et libre', () => {
  it('renvoie 201 avec le colis et crée le lien', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid);
    const res = await rattacher(c.codeSuivi, a.jetonAcces);
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({
      id: c.id,
      codeSuivi: c.codeSuivi,
      mode: 'MARITIME',
      entrepriseTransitaire: 'Fret Express',
      retard: { enRetard: false, joursRetard: 0, retardCumuleJours: 0 },
    });
    const lien = await prisma.colisLien.findFirst({ where: { colisId: c.id } });
    expect(lien?.clientId).toBe(aid);
  });

  it('ne renvoie au client ni le nom ni le téléphone du destinataire (champs figés)', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    const res = await rattacher(c.codeSuivi, a.jetonAcces);
    expect(Object.keys(res.json()).sort()).toEqual(
      [
        'codeSuivi',
        'creeLe',
        'datePrevueCourante',
        'datePrevueInitiale',
        'entrepriseTransitaire',
        'id',
        'identifiantTransport',
        'livreLe',
        'mode',
        'retard',
        'statut',
      ].sort(),
    );
  });

  it('accepte le code en minuscules avec des espaces', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    const saisie =
      ` ${c.codeSuivi.slice(0, 3)} ${c.codeSuivi.slice(3, 5)} ${c.codeSuivi.slice(5)} `.toLowerCase();
    const res = await rattacher(saisie, a.jetonAcces);
    expect(res.statusCode).toBe(201);
    expect(res.json().codeSuivi).toBe(c.codeSuivi);
    expect(await nombreLiens(c.id)).toBe(1);
  });

  it('refuse un format invalide avec 400 sans consommer d’essai (6 formats invalides puis bon code : 201)', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    for (const mauvais of ['', 'ABC', 'ABCDEFGHJ0', 'ABCDEFGHJKM', '!!!!!!!!!!', 'O0O0O0O0O0']) {
      expect((await rattacher(mauvais, a.jetonAcces)).statusCode).toBe(400);
    }
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(201);
  });

  it('refuse un corps sans code avec 400', async () => {
    const { a } = await contexte();
    const res = await app.inject({
      method: 'POST',
      url: '/client/colis/rattachement',
      payload: {},
      headers: avecJeton(a.jetonAcces),
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('critère 3 : message générique et idempotence', () => {
  it('code inconnu : 404 avec le message générique', async () => {
    const { a } = await contexte();
    const res = await rattacher(codeAleatoire(), a.jetonAcces);
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ message: MESSAGE_GENERIQUE });
  });

  it('code rattaché à un autre compte : même statut et même corps que le code inconnu', async () => {
    const { tid, a } = await contexte();
    const b = await session(clientB);
    const c = await colisEnBase(tid, { telephoneClient: TEL_B });
    expect((await rattacher(c.codeSuivi, b.jetonAcces)).statusCode).toBe(201);
    const pris = await rattacher(c.codeSuivi, a.jetonAcces);
    const inconnu = await rattacher(codeAleatoire(), a.jetonAcces);
    expect(pris.statusCode).toBe(404);
    expect(pris.statusCode).toBe(inconnu.statusCode);
    expect(pris.body).toBe(inconnu.body);
    expect(pris.json()).toEqual({ message: MESSAGE_GENERIQUE });
    expect(await nombreLiens(c.id)).toBe(1);
  });

  it('code déjà rattaché au compte lui-même : 200 avec le colis, sans second lien', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(201);
    const res = await rattacher(c.codeSuivi, a.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id: c.id, codeSuivi: c.codeSuivi });
    expect(await nombreLiens(c.id)).toBe(1);
  });

  it('un rattachement idempotent ne remet pas le compteur à zéro (sinon blocage contournable)', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid);
    await rattacher(c.codeSuivi, a.jetonAcces);
    for (let i = 0; i < 4; i++) await rattacher(codeAleatoire(), a.jetonAcces);
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(200);
    expect((await ligneEchecs(aid))?.echecs).toBe(4);
    expect((await rattacher(codeAleatoire(), a.jetonAcces)).statusCode).toBe(404);
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(429);
  });
});

describe('critère 4 : concurrence', () => {
  it('deux clients, même code, en parallèle : un 201, un 404 générique, un seul lien', async () => {
    const { tid, a } = await contexte();
    const b = await session(clientB);
    const c = await colisEnBase(tid, { telephoneClient: TEL_A });
    const [r1, r2] = await Promise.all([
      rattacher(c.codeSuivi, a.jetonAcces),
      rattacher(c.codeSuivi, b.jetonAcces),
    ]);
    const statuts = [r1.statusCode, r2.statusCode].sort();
    expect(statuts).toEqual([201, 404]);
    const perdant = r1.statusCode === 404 ? r1 : r2;
    expect(perdant.json()).toEqual({ message: MESSAGE_GENERIQUE });
    expect(await nombreLiens(c.id)).toBe(1);
  });

  it('le même client en parallèle : aucune erreur, au moins un 201, un seul lien', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    const reponses = await Promise.all([
      rattacher(c.codeSuivi, a.jetonAcces),
      rattacher(c.codeSuivi, a.jetonAcces),
    ]);
    for (const r of reponses) expect([200, 201]).toContain(r.statusCode);
    expect(reponses.some((r) => r.statusCode === 201)).toBe(true);
    expect(await nombreLiens(c.id)).toBe(1);
  });
});

describe('critère 5 : blocage après 5 codes erronés', () => {
  const echouer = (jeton: string) => rattacher(codeAleatoire(), jeton);

  it('5 échecs renvoient 404, puis la 6e tentative (bon code) renvoie 429', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    for (let i = 0; i < 5; i++) expect((await echouer(a.jetonAcces)).statusCode).toBe(404);
    const res = await rattacher(c.codeSuivi, a.jetonAcces);
    expect(res.statusCode).toBe(429);
    expect(res.json().message).toContain('tentatives');
    expect(await nombreLiens(c.id)).toBe(0);
  });

  it('le 5e échec renvoie 404, pas 429', async () => {
    const { a } = await contexte();
    for (let i = 0; i < 4; i++) await echouer(a.jetonAcces);
    expect((await echouer(a.jetonAcces)).statusCode).toBe(404);
  });

  it('le blocage dure 15 minutes et une tentative pendant le blocage ne le prolonge pas', async () => {
    const { a, aid } = await contexte();
    for (let i = 0; i < 5; i++) await echouer(a.jetonAcces);
    const avant = (await ligneEchecs(aid))!;
    expect(avant.bloqueJusquA).not.toBeNull();
    const quinzeMin = 15 * 60 * 1000;
    expect(Math.abs(avant.bloqueJusquA!.getTime() - (Date.now() + quinzeMin))).toBeLessThan(60_000);
    await echouer(a.jetonAcces);
    const apres = (await ligneEchecs(aid))!;
    expect(apres.bloqueJusquA!.getTime()).toBe(avant.bloqueJusquA!.getTime());
  });

  it('après expiration du blocage, le bon code passe (201)', async () => {
    const { tid, a, aid } = await contexte();
    const c = await colisEnBase(tid);
    for (let i = 0; i < 5; i++) await echouer(a.jetonAcces);
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(429);
    await mettreBloqueJusquA(aid, new Date(Date.now() - 1000));
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(201);
  });

  it('un succès remet le compteur à zéro : 4 échecs, succès, 5 échecs en 404 puis 429 à la 6e', async () => {
    const { tid, a } = await contexte();
    const c = await colisEnBase(tid);
    for (let i = 0; i < 4; i++) await echouer(a.jetonAcces);
    expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(201);
    for (let i = 0; i < 5; i++) expect((await echouer(a.jetonAcces)).statusCode).toBe(404);
    expect((await echouer(a.jetonAcces)).statusCode).toBe(429);
  });

  it('un code rattaché à un autre compte compte comme un échec', async () => {
    const { tid, a } = await contexte();
    const b = await session(clientB);
    const c = await colisEnBase(tid, { telephoneClient: TEL_B });
    await rattacher(c.codeSuivi, b.jetonAcces);
    for (let i = 0; i < 5; i++)
      expect((await rattacher(c.codeSuivi, a.jetonAcces)).statusCode).toBe(404);
    expect((await echouer(a.jetonAcces)).statusCode).toBe(429);
  });

  it('10 échecs en parallèle : au plus 5 réponses 404, le reste 429', async () => {
    const { a } = await contexte();
    const reponses = await Promise.all(Array.from({ length: 10 }, () => echouer(a.jetonAcces)));
    const statuts = reponses.map((r) => r.statusCode);
    expect(statuts.filter((s) => s === 404).length).toBeLessThanOrEqual(5);
    expect(statuts.every((s) => s === 404 || s === 429)).toBe(true);
    expect(statuts.filter((s) => s === 429).length).toBeGreaterThanOrEqual(5);
  });

  it('le blocage du compte A n’affecte pas le compte B', async () => {
    const { tid, a } = await contexte();
    const b = await session(clientB);
    const c = await colisEnBase(tid, { telephoneClient: TEL_B });
    for (let i = 0; i < 6; i++) await echouer(a.jetonAcces);
    expect((await echouer(a.jetonAcces)).statusCode).toBe(429);
    expect((await rattacher(c.codeSuivi, b.jetonAcces)).statusCode).toBe(201);
  });

  it('un succès qui finit après la pose du blocage ne l’efface pas', async () => {
    const { aid } = await contexte();
    const fin = new Date(Date.now() + 10 * 60 * 1000);
    await prisma.$executeRaw`INSERT INTO "EchecRattachement" ("clientId", "echecs", "bloqueJusquA") VALUES (${aid}::uuid, 0, ${fin})`;
    await effacerEchecs(prisma, aid);
    expect((await ligneEchecs(aid))?.bloqueJusquA?.getTime()).toBe(fin.getTime());
  });
});

describe('critère 6 : rôles', () => {
  it('un transitaire reçoit 403 sur les deux routes', async () => {
    const { t } = await contexte();
    expect((await enAttente(t.jetonAcces)).statusCode).toBe(403);
    expect((await rattacher(codeAleatoire(), t.jetonAcces)).statusCode).toBe(403);
  });

  it('sans jeton, 401 sur les deux routes', async () => {
    expect((await enAttente()).statusCode).toBe(401);
    expect((await rattacher(codeAleatoire())).statusCode).toBe(401);
  });
});
