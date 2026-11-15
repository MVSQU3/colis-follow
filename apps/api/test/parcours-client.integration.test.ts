import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app.js';
import { fermerPrisma } from '../src/db/client.js';
import { reinitialiserBase } from './db.js';

/*
 * #37 — Parcours client de bout en bout (US-01, US-05, US-06, US-10), uniquement par l'API :
 * un transitaire crée un colis → un client s'inscrit avec le même numéro → voit 1 colis en
 * attente → le rattache → le voit avec son retard ; un second client ne le voit pas et ne peut
 * pas le rattacher. Aucune écriture directe en base : le passage du temps est simulé par
 * l'horloge (seul `Date` est simulé, les minuteries restent réelles).
 */

const app = buildApp();

beforeEach(async () => {
  await reinitialiserBase();
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await app.close();
  await fermerPrisma();
});

const MOT_DE_PASSE = 'motdepasse123';
const MESSAGE_GENERIQUE = 'Code invalide ou déjà utilisé.';
const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

const transitaire = {
  nom: 'Moussa Diallo',
  telephone: '07 98 76 54 32',
  motDePasse: MOT_DE_PASSE,
  role: 'TRANSITAIRE',
  nomEntreprise: 'Fret Express',
};
// Même numéro que le colis, saisi au format international : la normalisation doit les rapprocher.
const clientA = {
  nom: 'Awa Traoré',
  telephone: '+225 07 12 34 56 78',
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};
const clientB = {
  nom: 'Koffi Yao',
  telephone: '05 44 33 22 11',
  motDePasse: MOT_DE_PASSE,
  role: 'CLIENT',
};

type Session = { utilisateur: { id: string }; jetonAcces: string };

const avecJeton = (jeton: string) => ({ authorization: `Bearer ${jeton}` });

async function inscrire(corps: object): Promise<Session> {
  const res = await app.inject({ method: 'POST', url: '/auth/inscription', payload: corps });
  expect(res.statusCode).toBe(201);
  return res.json() as Session;
}

async function connecter(telephone: string): Promise<Session> {
  const res = await app.inject({
    method: 'POST',
    url: '/auth/connexion',
    payload: { telephone, motDePasse: MOT_DE_PASSE },
  });
  expect(res.statusCode).toBe(200);
  return res.json() as Session;
}

const get = (url: string, jeton: string) =>
  app.inject({ method: 'GET', url, headers: avecJeton(jeton) });

const rattacher = (code: string, jeton: string) =>
  app.inject({
    method: 'POST',
    url: '/client/colis/rattachement',
    payload: { code },
    headers: avecJeton(jeton),
  });

function jourUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

describe('parcours client de bout en bout (#37)', () => {
  it('création → en attente → rattachement → retard ; un second client reste isolé', async () => {
    const maintenant = new Date();
    const demain = jourUtc(new Date(maintenant.getTime() + MS_PAR_JOUR));

    // 1. Le transitaire crée un colis pour le numéro du client A.
    const t = await inscrire(transitaire);
    const creation = await app.inject({
      method: 'POST',
      url: '/transitaire/colis',
      headers: avecJeton(t.jetonAcces),
      payload: {
        nomClient: 'Awa Traoré',
        telephoneClient: '07 12 34 56 78',
        mode: 'MARITIME',
        datePrevue: demain,
      },
    });
    expect(creation.statusCode).toBe(201);
    const colis = creation.json() as { id: string; codeSuivi: string };

    // 2. Le client A s'inscrit avec le même numéro et voit 1 colis en attente, sans le voir encore.
    const a = await inscrire(clientA);
    const attenteA = await get('/client/colis/en-attente', a.jetonAcces);
    expect(attenteA.statusCode).toBe(200);
    expect(attenteA.json()).toMatchObject({ nombre: 1 });
    expect((await get('/client/colis', a.jetonAcces)).json()).toMatchObject({ elements: [] });

    // 3. Il le rattache avec le code de suivi.
    const rattachement = await rattacher(colis.codeSuivi, a.jetonAcces);
    expect(rattachement.statusCode).toBe(201);
    expect(rattachement.json()).toMatchObject({
      id: colis.id,
      codeSuivi: colis.codeSuivi,
      entrepriseTransitaire: 'Fret Express',
    });
    expect((await get('/client/colis/en-attente', a.jetonAcces)).json()).toMatchObject({
      nombre: 0,
    });

    // 4. Le second client, inscrit avec un autre numéro, n'a rien en attente.
    const b = await inscrire(clientB);
    expect((await get('/client/colis/en-attente', b.jetonAcces)).json()).toMatchObject({
      nombre: 0,
    });

    // 5. Quatre jours plus tard (date prévue dépassée de 3 jours), A se reconnecte.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(maintenant.getTime() + 4 * MS_PAR_JOUR));
    // Le jeton d'accès (15 min) a expiré : il faut se reconnecter.
    expect((await get('/client/colis', a.jetonAcces)).statusCode).toBe(401);
    const a2 = await connecter(clientA.telephone);

    const liste = await get('/client/colis', a2.jetonAcces);
    expect(liste.statusCode).toBe(200);
    const elements = (liste.json() as { elements: { id: string }[] }).elements;
    expect(elements).toHaveLength(1);
    expect(elements[0]).toMatchObject({
      id: colis.id,
      datePrevueCourante: demain,
      retard: { enRetard: true, joursRetard: 3 },
    });

    const detail = await get(`/client/colis/${colis.id}`, a2.jetonAcces);
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      id: colis.id,
      retard: { enRetard: true, joursRetard: 3, retardCumuleJours: 3 },
    });

    // 6. Le client B ne le voit pas et ne peut pas le rattacher (même message qu'un code inconnu).
    const b2 = await connecter(clientB.telephone);
    expect((await get('/client/colis', b2.jetonAcces)).json()).toMatchObject({ elements: [] });
    expect((await get(`/client/colis/${colis.id}`, b2.jetonAcces)).statusCode).toBe(404);
    expect((await get(`/client/colis/${colis.id}/historique`, b2.jetonAcces)).statusCode).toBe(404);
    expect((await get(`/client/colis/${colis.id}/reports`, b2.jetonAcces)).statusCode).toBe(404);
    const volB = await rattacher(colis.codeSuivi, b2.jetonAcces);
    expect(volB.statusCode).toBe(404);
    expect(volB.json()).toMatchObject({ message: MESSAGE_GENERIQUE });
    const inconnu = await rattacher('ZZZZZZZZZZ', b2.jetonAcces);
    expect(inconnu.statusCode).toBe(volB.statusCode);
    expect(inconnu.json()).toEqual(volB.json());

    // A le voit toujours, seul.
    expect((await get(`/client/colis/${colis.id}`, a2.jetonAcces)).statusCode).toBe(200);
  });
});
