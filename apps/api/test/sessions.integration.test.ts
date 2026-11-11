import { createHash, createHmac } from 'node:crypto';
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
const TEL_SAISI = '07 12 34 56 78';
const TEL_NORMALISE = '+2250712345678';

const client = {
  nom: 'Awa Traoré',
  telephone: TEL_SAISI,
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};
const transitaire = {
  nom: 'Moussa Diallo',
  telephone: '07 98 76 54 32',
  motDePasse: MOT_DE_PASSE,
  role: 'TRANSITAIRE',
  nomEntreprise: 'Fret Express',
};

const WEB = { 'x-client': 'web' };

const inscrire = (corps: object, entetes: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: '/auth/inscription', payload: corps, headers: entetes });
const connecter = (corps: object, entetes: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: '/auth/connexion', payload: corps, headers: entetes });
const renouveler = (corps?: object, entetes: Record<string, string> = {}) =>
  app.inject({
    method: 'POST',
    url: '/auth/renouvellement',
    payload: corps ?? {},
    headers: entetes,
  });
const deconnecter = (corps?: object, entetes: Record<string, string> = {}) =>
  app.inject({
    method: 'POST',
    url: '/auth/deconnexion',
    payload: corps ?? {},
    headers: entetes,
  });
const get = (url: string, jeton?: string) =>
  app.inject({
    method: 'GET',
    url,
    headers: jeton ? { authorization: `Bearer ${jeton}` } : {},
  });

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

function decoderJwt(jeton: string) {
  const [, charge = ''] = jeton.split('.');
  return JSON.parse(Buffer.from(charge, 'base64url').toString('utf8'));
}

function signerJwt(charge: object, secret = process.env.JWT_SECRET ?? '') {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const brut = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(charge)}`;
  return `${brut}.${createHmac('sha256', secret).update(brut).digest('base64url')}`;
}

function cookies(res: { headers: Record<string, unknown> }): string[] {
  const v = res.headers['set-cookie'];
  return Array.isArray(v) ? (v as string[]) : v ? [String(v)] : [];
}
function cookieRenouvellement(res: { headers: Record<string, unknown> }): string | undefined {
  return cookies(res).find((c) => c.startsWith('jetonRenouvellement='));
}
function valeurCookie(c: string): string {
  return c.split(';')[0]!.slice('jetonRenouvellement='.length);
}

async function creerClientConnecte() {
  const corps = (await inscrire(client)).json();
  return corps as {
    utilisateur: { id: string };
    jetonAcces: string;
    jetonRenouvellement: string;
  };
}

describe('critère 1 : jeton d’accès 15 min et jeton de renouvellement rotatif haché', () => {
  it('renouvelle la session : 200, nouveaux jetons, utilisateur sans hash', async () => {
    const s = await creerClientConnecte();
    const res = await renouveler({ jetonRenouvellement: s.jetonRenouvellement });
    expect(res.statusCode).toBe(200);
    const corps = res.json();
    expect(corps.utilisateur).toMatchObject({ id: s.utilisateur.id, role: 'CLIENT' });
    expect(corps.utilisateur).not.toHaveProperty('motDePasseHash');
    expect(typeof corps.jetonAcces).toBe('string');
    expect(typeof corps.jetonRenouvellement).toBe('string');
    expect(corps.jetonRenouvellement).not.toBe(s.jetonRenouvellement);
  });

  it('le nouveau jeton d’accès porte sub, role et dure 15 minutes', async () => {
    const s = await creerClientConnecte();
    const corps = (await renouveler({ jetonRenouvellement: s.jetonRenouvellement })).json();
    const charge = decoderJwt(corps.jetonAcces);
    expect(charge.sub).toBe(s.utilisateur.id);
    expect(charge.role).toBe('CLIENT');
    expect(charge.exp - charge.iat).toBe(900);
  });

  it('révoque l’ancien jeton en base et stocke le nouveau haché, non révoqué', async () => {
    const s = await creerClientConnecte();
    const corps = (await renouveler({ jetonRenouvellement: s.jetonRenouvellement })).json();
    const ancien = await prisma.refreshToken.findUnique({
      where: { empreinte: sha256(s.jetonRenouvellement) },
    });
    expect(ancien?.revoqueLe).not.toBeNull();
    const nouveau = await prisma.refreshToken.findUnique({
      where: { empreinte: sha256(corps.jetonRenouvellement) },
    });
    expect(nouveau).not.toBeNull();
    expect(nouveau?.revoqueLe).toBeNull();
  });

  it('rejeu d’un jeton déjà utilisé : 401 et toutes les sessions de l’utilisateur sont révoquées', async () => {
    const s = await creerClientConnecte();
    const rotation = (await renouveler({ jetonRenouvellement: s.jetonRenouvellement })).json();
    const rejeu = await renouveler({ jetonRenouvellement: s.jetonRenouvellement });
    expect(rejeu.statusCode).toBe(401);
    expect(typeof rejeu.json().message).toBe('string');
    const apres = await renouveler({ jetonRenouvellement: rotation.jetonRenouvellement });
    expect(apres.statusCode).toBe(401);
  });

  it('refuse un jeton de renouvellement inconnu (401 avec message)', async () => {
    const res = await renouveler({ jetonRenouvellement: 'jeton-inconnu' });
    expect(res.statusCode).toBe(401);
    expect(typeof res.json().message).toBe('string');
  });

  it('refuse un jeton de renouvellement expiré (401)', async () => {
    const s = await creerClientConnecte();
    await prisma.refreshToken.update({
      where: { empreinte: sha256(s.jetonRenouvellement) },
      data: { expireLe: new Date(Date.now() - 1000) },
    });
    const res = await renouveler({ jetonRenouvellement: s.jetonRenouvellement });
    expect(res.statusCode).toBe(401);
    expect(typeof res.json().message).toBe('string');
  });

  it('refuse un renouvellement sans jeton ni cookie (401)', async () => {
    const res = await renouveler({});
    expect(res.statusCode).toBe(401);
    expect(typeof res.json().message).toBe('string');
  });

  it('garde : jeton d’accès expiré refusé (401)', async () => {
    const s = await creerClientConnecte();
    const passe = Math.floor(Date.now() / 1000) - 3600;
    const jeton = signerJwt({
      sub: s.utilisateur.id,
      role: 'CLIENT',
      iat: passe - 900,
      exp: passe,
    });
    expect((await get('/client/moi', jeton)).statusCode).toBe(401);
  });

  it('garde : jeton d’accès à signature invalide refusé (401)', async () => {
    const s = await creerClientConnecte();
    const now = Math.floor(Date.now() / 1000);
    const jeton = signerJwt(
      { sub: s.utilisateur.id, role: 'CLIENT', iat: now, exp: now + 900 },
      'autre-secret',
    );
    expect((await get('/client/moi', jeton)).statusCode).toBe(401);
  });

  it('garde : sans en-tête Authorization (401)', async () => {
    expect((await get('/client/moi')).statusCode).toBe(401);
  });
});

describe('critère 2 : déconnexion', () => {
  it('révoque le jeton : 204, revoqueLe en base, renouvellement ensuite refusé', async () => {
    const s = await creerClientConnecte();
    const res = await deconnecter({ jetonRenouvellement: s.jetonRenouvellement });
    expect(res.statusCode).toBe(204);
    const ligne = await prisma.refreshToken.findUnique({
      where: { empreinte: sha256(s.jetonRenouvellement) },
    });
    expect(ligne?.revoqueLe).not.toBeNull();
    const apres = await renouveler({ jetonRenouvellement: s.jetonRenouvellement });
    expect(apres.statusCode).toBe(401);
  });

  it('est idempotente : seconde déconnexion avec le même jeton, 204', async () => {
    const s = await creerClientConnecte();
    await deconnecter({ jetonRenouvellement: s.jetonRenouvellement });
    const res = await deconnecter({ jetonRenouvellement: s.jetonRenouvellement });
    expect(res.statusCode).toBe(204);
  });

  it('ne révèle rien pour un jeton inconnu : 204', async () => {
    const res = await deconnecter({ jetonRenouvellement: 'jeton-inconnu' });
    expect(res.statusCode).toBe(204);
  });

  it('laisse valides les autres sessions du même utilisateur', async () => {
    const a = await creerClientConnecte();
    const b = (await connecter({ telephone: TEL_SAISI, motDePasse: MOT_DE_PASSE })).json();
    await deconnecter({ jetonRenouvellement: a.jetonRenouvellement });
    const res = await renouveler({ jetonRenouvellement: b.jetonRenouvellement });
    expect(res.statusCode).toBe(200);
  });
});

describe('critère 3 : blocage après 5 échecs consécutifs', () => {
  const echouer = (tel = TEL_SAISI) =>
    connecter({ telephone: tel, motDePasse: 'mauvais-mot-de-passe' });
  const bon = (tel = TEL_SAISI) => connecter({ telephone: tel, motDePasse: MOT_DE_PASSE });

  it('5 échecs renvoient 401 chacun, puis la 6e tentative (bon mot de passe) renvoie 429', async () => {
    await inscrire(client);
    for (let i = 0; i < 5; i++) expect((await echouer()).statusCode).toBe(401);
    const res = await bon();
    expect(res.statusCode).toBe(429);
    expect(res.json().message).toContain('tentatives');
  });

  it('le 5e échec renvoie 401, pas 429', async () => {
    await inscrire(client);
    for (let i = 0; i < 4; i++) await echouer();
    expect((await echouer()).statusCode).toBe(401);
  });

  it('numéro inconnu : 5×401 puis 429, même statut et même corps qu’un compte connu bloqué', async () => {
    await inscrire(client);
    const inconnu = '07 55 55 55 55';
    for (let i = 0; i < 5; i++) {
      await echouer();
      expect((await echouer(inconnu)).statusCode).toBe(401);
    }
    // le compte connu a subi 10 échecs : bloqué lui aussi
    const connu = await bon();
    const inconnuBloque = await bon(inconnu);
    expect(inconnuBloque.statusCode).toBe(429);
    expect(inconnuBloque.json().message).toContain('tentatives');
    expect(connu.statusCode).toBe(inconnuBloque.statusCode);
    expect(connu.body).toBe(inconnuBloque.body);
  });

  it('le blocage dure 15 minutes : après expiration, le bon mot de passe passe (200)', async () => {
    await inscrire(client);
    for (let i = 0; i < 5; i++) await echouer();
    expect((await bon()).statusCode).toBe(429);
    const ligne = await prisma.echecConnexion.findUniqueOrThrow({
      where: { telephone: TEL_NORMALISE },
    });
    expect(ligne.bloqueJusquA).not.toBeNull();
    const quinzeMin = 15 * 60 * 1000;
    expect(Math.abs(ligne.bloqueJusquA!.getTime() - (Date.now() + quinzeMin))).toBeLessThan(60_000);
    await prisma.echecConnexion.update({
      where: { telephone: TEL_NORMALISE },
      data: { bloqueJusquA: new Date(Date.now() - 1000) },
    });
    expect((await bon()).statusCode).toBe(200);
  });

  it('un succès remet le compteur à zéro : 4 échecs, 1 succès, 4 échecs, puis succès (200)', async () => {
    await inscrire(client);
    for (let i = 0; i < 4; i++) await echouer();
    expect((await bon()).statusCode).toBe(200);
    for (let i = 0; i < 4; i++) await echouer();
    expect((await bon()).statusCode).toBe(200);
  });

  it('cumule les échecs sur le numéro normalisé, quelle que soit la saisie', async () => {
    await inscrire(client);
    for (let i = 0; i < 3; i++) await echouer('07 12 34 56 78');
    for (let i = 0; i < 2; i++) await echouer('+225 0712345678');
    expect((await bon('0712345678')).statusCode).toBe(429);
    const ligne = await prisma.echecConnexion.findMany();
    expect(ligne.map((l) => l.telephone)).toEqual([TEL_NORMALISE]);
  });
});

describe('critère 4 : rôles', () => {
  it('GET /transitaire/moi : 403 avec un jeton CLIENT', async () => {
    const s = await creerClientConnecte();
    const res = await get('/transitaire/moi', s.jetonAcces);
    expect(res.statusCode).toBe(403);
    expect(typeof res.json().message).toBe('string');
  });

  it('GET /transitaire/moi : 200 avec un jeton TRANSITAIRE, sans hash', async () => {
    const t = (await inscrire(transitaire)).json();
    const res = await get('/transitaire/moi', t.jetonAcces);
    expect(res.statusCode).toBe(200);
    const u = res.json().utilisateur;
    expect(u).toMatchObject({
      id: t.utilisateur.id,
      role: 'TRANSITAIRE',
      nomEntreprise: 'Fret Express',
    });
    expect(u).not.toHaveProperty('motDePasseHash');
  });

  it('GET /client/moi : 403 avec un jeton TRANSITAIRE', async () => {
    const t = (await inscrire(transitaire)).json();
    const res = await get('/client/moi', t.jetonAcces);
    expect(res.statusCode).toBe(403);
    expect(typeof res.json().message).toBe('string');
  });

  it('GET /client/moi : 200 avec un jeton CLIENT', async () => {
    const s = await creerClientConnecte();
    const res = await get('/client/moi', s.jetonAcces);
    expect(res.statusCode).toBe(200);
    expect(res.json().utilisateur).toMatchObject({ id: s.utilisateur.id, role: 'CLIENT' });
  });

  it('sans jeton : 401 sur les deux routes', async () => {
    expect((await get('/transitaire/moi')).statusCode).toBe(401);
    expect((await get('/client/moi')).statusCode).toBe(401);
  });
});

describe('cookie web (X-Client: web)', () => {
  it('connexion : cookie HttpOnly, SameSite=Strict, Path=/auth ; pas de jeton dans le corps', async () => {
    await inscrire(client);
    const res = await connecter({ telephone: TEL_SAISI, motDePasse: MOT_DE_PASSE }, WEB);
    expect(res.statusCode).toBe(200);
    const c = cookieRenouvellement(res);
    expect(c).toBeDefined();
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=Strict/i);
    expect(c).toMatch(/Path=\/auth/i);
    expect(res.json()).not.toHaveProperty('jetonRenouvellement');
    expect(typeof res.json().jetonAcces).toBe('string');
  });

  it('inscription : même cookie, pas de jeton de renouvellement dans le corps', async () => {
    const res = await inscrire(client, WEB);
    expect(res.statusCode).toBe(201);
    const c = cookieRenouvellement(res);
    expect(c).toBeDefined();
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=Strict/i);
    expect(c).toMatch(/Path=\/auth/i);
    expect(res.json()).not.toHaveProperty('jetonRenouvellement');
    expect(typeof res.json().jetonAcces).toBe('string');
  });

  it('renouvellement avec le cookie : 200, nouveau cookie, pas de jeton dans le corps', async () => {
    const ins = await inscrire(client, WEB);
    const ancien = valeurCookie(cookieRenouvellement(ins)!);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/renouvellement',
      headers: { ...WEB, cookie: `jetonRenouvellement=${ancien}` },
    });
    expect(res.statusCode).toBe(200);
    const c = cookieRenouvellement(res);
    expect(c).toBeDefined();
    expect(valeurCookie(c!)).not.toBe(ancien);
    expect(res.json()).not.toHaveProperty('jetonRenouvellement');
    expect(typeof res.json().jetonAcces).toBe('string');
  });

  it('déconnexion avec le cookie : 204, cookie effacé, jeton révoqué en base', async () => {
    const ins = await inscrire(client, WEB);
    const valeur = valeurCookie(cookieRenouvellement(ins)!);
    const res = await app.inject({
      method: 'POST',
      url: '/auth/deconnexion',
      headers: { ...WEB, cookie: `jetonRenouvellement=${valeur}` },
    });
    expect(res.statusCode).toBe(204);
    const c = cookieRenouvellement(res);
    expect(c).toBeDefined();
    expect(c).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i);
    const ligne = await prisma.refreshToken.findUnique({ where: { empreinte: sha256(valeur) } });
    expect(ligne?.revoqueLe).not.toBeNull();
  });

  it('sans X-Client: web, comportement mobile : jeton dans le corps, pas de set-cookie', async () => {
    await inscrire(client);
    const res = await connecter({ telephone: TEL_SAISI, motDePasse: MOT_DE_PASSE });
    expect(res.statusCode).toBe(200);
    expect(typeof res.json().jetonRenouvellement).toBe('string');
    expect(cookieRenouvellement(res)).toBeUndefined();
  });
});

describe('concurrence et cas limites (review et audit de sécurité)', () => {
  const mauvais = { telephone: TEL_SAISI, motDePasse: 'mauvais-mot-de-passe' };

  it('10 connexions fausses en parallèle : au plus 5 évaluées (401), les autres 429, puis bloqué', async () => {
    await inscrire(client);
    const reponses = await Promise.all(Array.from({ length: 10 }, () => connecter(mauvais)));
    const statuts = reponses.map((r) => r.statusCode);
    expect(statuts.filter((s) => s === 401).length).toBeLessThanOrEqual(5);
    expect(statuts.every((s) => s === 401 || s === 429)).toBe(true);
    expect((await connecter({ telephone: TEL_SAISI, motDePasse: MOT_DE_PASSE })).statusCode).toBe(
      429,
    );
  });

  it('une tentative pendant le blocage ne prolonge pas le blocage', async () => {
    await inscrire(client);
    for (let i = 0; i < 5; i++) await connecter(mauvais);
    const avant = await prisma.echecConnexion.findUniqueOrThrow({
      where: { telephone: TEL_NORMALISE },
    });
    expect((await connecter(mauvais)).statusCode).toBe(429);
    const apres = await prisma.echecConnexion.findUniqueOrThrow({
      where: { telephone: TEL_NORMALISE },
    });
    expect(apres.bloqueJusquA).toEqual(avant.bloqueJusquA);
    expect(apres.echecs).toBe(avant.echecs);
  });

  it('web : un jeton envoyé dans le corps sans cookie est ignoré (401)', async () => {
    const s = await creerClientConnecte();
    const res = await renouveler({ jetonRenouvellement: s.jetonRenouvellement }, WEB);
    expect(res.statusCode).toBe(401);
  });

  it('web : cookie démesuré refusé sans erreur serveur', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/renouvellement',
      headers: { ...WEB, cookie: `jetonRenouvellement=${'a'.repeat(600)}` },
    });
    expect([400, 401]).toContain(res.statusCode);
  });

  it('deux renouvellements simultanés du même jeton : un seul réussit (comportement accepté)', async () => {
    const s = await creerClientConnecte();
    const [a, b] = await Promise.all([
      renouveler({ jetonRenouvellement: s.jetonRenouvellement }),
      renouveler({ jetonRenouvellement: s.jetonRenouvellement }),
    ]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 401]);
  });

  it('rejeu d’un jeton révoqué puis expiré : toutes les sessions sont révoquées', async () => {
    const s = await creerClientConnecte();
    const rotation = (await renouveler({ jetonRenouvellement: s.jetonRenouvellement })).json();
    await prisma.refreshToken.update({
      where: { empreinte: sha256(s.jetonRenouvellement) },
      data: { expireLe: new Date(Date.now() - 1000) },
    });
    expect((await renouveler({ jetonRenouvellement: s.jetonRenouvellement })).statusCode).toBe(401);
    expect(
      (await renouveler({ jetonRenouvellement: rotation.jetonRenouvellement })).statusCode,
    ).toBe(401);
  });
});
