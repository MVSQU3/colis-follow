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

const MESSAGE_DOUBLON = 'Ce numéro de téléphone est déjà utilisé.';
const MESSAGE_CONNEXION = 'Téléphone ou mot de passe incorrect.';

const clientValide = {
  nom: 'Awa Traoré',
  telephone: '07 12 34 56 78',
  motDePasse: 'motdepasse123',
  role: 'CLIENT',
};

const inscrire = (corps: unknown) =>
  app.inject({ method: 'POST', url: '/auth/inscription', payload: corps as object });
const connecter = (corps: unknown) =>
  app.inject({ method: 'POST', url: '/auth/connexion', payload: corps as object });

function decoderJwt(jeton: string) {
  const [entete = '', charge = '', signature = ''] = jeton.split('.');
  const json = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
  return { entete: json(entete), charge: json(charge), signature, brut: `${entete}.${charge}` };
}

describe('critère 1 : inscription valide', () => {
  it('crée un client et renvoie 201 avec utilisateur et jetons, sans hash', async () => {
    const res = await inscrire(clientValide);
    expect(res.statusCode).toBe(201);
    const corps = res.json();
    expect(corps.utilisateur).toMatchObject({
      nom: 'Awa Traoré',
      telephone: '+2250712345678',
      role: 'CLIENT',
    });
    expect(typeof corps.utilisateur.id).toBe('string');
    expect(corps.utilisateur).toHaveProperty('nomEntreprise');
    expect(corps.utilisateur).not.toHaveProperty('motDePasseHash');
    expect(res.body).not.toContain('argon2');
    expect(typeof corps.jetonAcces).toBe('string');
    expect(typeof corps.jetonRenouvellement).toBe('string');
    expect(await prisma.user.count()).toBe(1);
  });

  it('renvoie un jeton d’accès JWT HS256 signé, avec sub, role et 15 minutes de validité', async () => {
    const corps = (await inscrire(clientValide)).json();
    const jwt = decoderJwt(corps.jetonAcces);
    expect(jwt.entete.alg).toBe('HS256');
    expect(jwt.charge.sub).toBe(corps.utilisateur.id);
    expect(jwt.charge.role).toBe('CLIENT');
    expect(jwt.charge.exp - jwt.charge.iat).toBe(900);
    const attendue = createHmac('sha256', process.env.JWT_SECRET ?? '')
      .update(jwt.brut)
      .digest('base64url');
    expect(jwt.signature).toBe(attendue);
  });

  it('stocke le jeton de renouvellement haché, valable 30 jours, non révoqué', async () => {
    const corps = (await inscrire(clientValide)).json();
    const jeton: string = corps.jetonRenouvellement;
    const lignes = await prisma.refreshToken.findMany({ where: { userId: corps.utilisateur.id } });
    expect(lignes).toHaveLength(1);
    const ligne = lignes[0]!;
    expect(ligne.empreinte).not.toBe(jeton);
    expect(ligne.empreinte).toBe(createHash('sha256').update(jeton).digest('hex'));
    expect(ligne.revoqueLe).toBeNull();
    const trenteJours = 30 * 24 * 3600 * 1000;
    expect(Math.abs(ligne.expireLe.getTime() - (Date.now() + trenteJours))).toBeLessThan(60_000);
  });

  it('stocke le mot de passe haché en argon2id', async () => {
    await inscrire(clientValide);
    const user = await prisma.user.findFirstOrThrow();
    expect(user.motDePasseHash.startsWith('$argon2id$')).toBe(true);
    expect(user.motDePasseHash).not.toContain('motdepasse123');
  });

  it('inscrit un transitaire avec son nom d’entreprise', async () => {
    const res = await inscrire({
      ...clientValide,
      role: 'TRANSITAIRE',
      nomEntreprise: 'Fret Express',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().utilisateur).toMatchObject({
      role: 'TRANSITAIRE',
      nomEntreprise: 'Fret Express',
      telephone: '+2250712345678',
    });
  });
});

describe('critère 2 : refus avec message clair', () => {
  it('refuse un numéro déjà utilisé (409) et ne crée pas de second compte', async () => {
    await inscrire(clientValide);
    const res = await inscrire({ ...clientValide, nom: 'Autre' });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe(MESSAGE_DOUBLON);
    expect(await prisma.user.count()).toBe(1);
  });

  it('refuse un numéro invalide (400, champs.telephone) sans créer de compte', async () => {
    const res = await inscrire({ ...clientValide, telephone: '123' });
    expect(res.statusCode).toBe(400);
    const corps = res.json();
    expect(typeof corps.message).toBe('string');
    expect(typeof corps.champs.telephone).toBe('string');
    expect(await prisma.user.count()).toBe(0);
  });

  it('refuse un mot de passe de 7 caractères (400, champs.motDePasse)', async () => {
    const res = await inscrire({ ...clientValide, motDePasse: '1234567' });
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.motDePasse).toBe('string');
    expect(await prisma.user.count()).toBe(0);
  });

  it('refuse un transitaire sans nom d’entreprise (400, champs.nomEntreprise)', async () => {
    const res = await inscrire({ ...clientValide, role: 'TRANSITAIRE' });
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.nomEntreprise).toBe('string');
    expect(await prisma.user.count()).toBe(0);
  });

  it('refuse un corps vide (400)', async () => {
    const res = await inscrire({});
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().message).toBe('string');
  });
});

describe('critère 3 : même numéro quelle que soit la saisie', () => {
  it('refuse « +225 0712345678 » après inscription de « 07 12 34 56 78 »', async () => {
    await inscrire(clientValide);
    const res = await inscrire({ ...clientValide, telephone: '+225 0712345678' });
    expect(res.statusCode).toBe(409);
    expect(res.json().message).toBe(MESSAGE_DOUBLON);
    expect(await prisma.user.count()).toBe(1);
  });

  it('connecte avec « +225 0712345678 » un compte inscrit avec « 07 12 34 56 78 »', async () => {
    await inscrire(clientValide);
    const res = await connecter({ telephone: '+225 0712345678', motDePasse: 'motdepasse123' });
    expect(res.statusCode).toBe(200);
  });

  it('stocke le numéro au format international', async () => {
    await inscrire(clientValide);
    const user = await prisma.user.findFirstOrThrow();
    expect(user.telephone).toBe('+2250712345678');
  });
});

describe('critère 4 : connexion', () => {
  it('renvoie 401 générique pour un mauvais mot de passe', async () => {
    await inscrire(clientValide);
    const res = await connecter({ telephone: '0712345678', motDePasse: 'mauvais-mot-de-passe' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ message: MESSAGE_CONNEXION });
  });

  it('renvoie 401 pour un numéro inconnu', async () => {
    const res = await connecter({ telephone: '0799999999', motDePasse: 'motdepasse123' });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ message: MESSAGE_CONNEXION });
  });

  it('ne révèle pas si le numéro existe : statut et corps identiques', async () => {
    await inscrire(clientValide);
    const mauvais = await connecter({
      telephone: '0712345678',
      motDePasse: 'mauvais-mot-de-passe',
    });
    const inconnu = await connecter({
      telephone: '0799999999',
      motDePasse: 'mauvais-mot-de-passe',
    });
    expect(mauvais.statusCode).toBe(inconnu.statusCode);
    expect(mauvais.body).toBe(inconnu.body);
  });

  it('connexion valide : 200, même forme, nouveaux jetons à chaque connexion', async () => {
    const inscription = (await inscrire(clientValide)).json();
    const res = await connecter({ telephone: '0712345678', motDePasse: 'motdepasse123' });
    expect(res.statusCode).toBe(200);
    const corps = res.json();
    expect(corps.utilisateur).toMatchObject({
      id: inscription.utilisateur.id,
      telephone: '+2250712345678',
      role: 'CLIENT',
    });
    expect(corps.utilisateur).not.toHaveProperty('motDePasseHash');
    expect(decoderJwt(corps.jetonAcces).charge.sub).toBe(inscription.utilisateur.id);
    expect(corps.jetonRenouvellement).not.toBe(inscription.jetonRenouvellement);
    expect(await prisma.refreshToken.count({ where: { userId: inscription.utilisateur.id } })).toBe(
      2,
    );
  });
});

describe('nom d’entreprise envoyé par un client (revue)', () => {
  it('est ignoré : 201 et nomEntreprise null en réponse et en base', async () => {
    const res = await inscrire({ ...clientValide, nomEntreprise: 'Fret Express' });
    expect(res.statusCode).toBe(201);
    expect(res.json().utilisateur.nomEntreprise).toBeNull();
    const user = await prisma.user.findFirstOrThrow();
    expect(user.nomEntreprise).toBeNull();
  });
});

describe('longueurs maximales (revue de sécurité)', () => {
  it('refuse un nom de plus de 100 caractères sans créer de compte', async () => {
    const res = await inscrire({ ...clientValide, nom: 'a'.repeat(101) });
    expect(res.statusCode).toBe(400);
    expect(typeof res.json().champs.nom).toBe('string');
    expect(await prisma.user.count()).toBe(0);
  });
});
