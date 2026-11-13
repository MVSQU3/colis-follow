import { erreur, installerReseau, restaurerReseau } from '../test/reseau';
import { appelerApi } from './client';
import { urlApi } from './config';
import { ErreurApi, MESSAGE_INJOIGNABLE, MESSAGE_PAR_DEFAUT } from './erreurs';

const ENV = process.env.EXPO_PUBLIC_API_URL;
beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
});
afterEach(() => {
  restaurerReseau();
  process.env.EXPO_PUBLIC_API_URL = ENV;
});

async function capter(p: Promise<unknown>): Promise<ErreurApi> {
  try {
    await p;
  } catch (e) {
    return e as ErreurApi;
  }
  throw new Error('aucune erreur levée');
}

describe('urlApi', () => {
  it("retire la barre finale de l'URL", () => {
    expect(urlApi()).toBe('http://api.test');
  });
  it('lève si la variable est absente', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(() => urlApi()).toThrow();
  });
  it('lève si la variable est vide', () => {
    process.env.EXPO_PUBLIC_API_URL = '';
    expect(() => urlApi()).toThrow();
  });
});

describe('appelerApi', () => {
  it('appelle URL de base + chemin en GET sans corps ni Content-Type', async () => {
    const r = installerReseau({ 'GET /colis': { corps: [] } });
    await appelerApi('/colis');
    expect(r.journal[0]).toMatchObject({ methode: 'GET', chemin: '/colis', corps: undefined });
    expect(r.journal[0]!.entetes['content-type']).toBeUndefined();
    expect(r.journal[0]!.entetes['authorization']).toBeUndefined();
  });

  it('envoie un corps JSON avec Content-Type application/json', async () => {
    const r = installerReseau({ 'POST /x': { corps: {} } });
    await appelerApi('/x', { methode: 'POST', corps: { a: 1 } });
    expect(r.journal[0]!.corps).toEqual({ a: 1 });
    expect(r.journal[0]!.entetes['content-type']).toContain('application/json');
  });

  it('envoie Authorization: Bearer quand un jeton est fourni', async () => {
    const r = installerReseau({ 'GET /x': { corps: {} } });
    await appelerApi('/x', { jeton: 'abc' });
    expect(r.journal[0]!.entetes['authorization']).toBe('Bearer abc');
  });

  it("n'envoie jamais X-Client ni credentials include", async () => {
    const r = installerReseau({ 'POST /x': { corps: {} } });
    await appelerApi('/x', { methode: 'POST', corps: {}, jeton: 'abc' });
    expect(r.journal[0]!.entetes['x-client']).toBeUndefined();
    expect(r.journal[0]!.credentials).not.toBe('include');
  });

  it('renvoie le JSON parsé sur 2xx', async () => {
    installerReseau({ 'GET /x': { corps: { ok: true } } });
    await expect(appelerApi('/x')).resolves.toEqual({ ok: true });
  });

  it('renvoie undefined sur 204', async () => {
    installerReseau({ 'POST /x': { statut: 204 } });
    await expect(appelerApi('/x', { methode: 'POST' })).resolves.toBeUndefined();
  });

  it('transforme une erreur HTTP en ErreurApi avec statut, message et champs', async () => {
    installerReseau({ 'GET /x': erreur(422, 'Invalide', { telephone: 'Numéro invalide' }) });
    const e = await capter(appelerApi('/x'));
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(422);
    expect(e.message).toBe('Invalide');
    expect(e.champs).toEqual({ telephone: 'Numéro invalide' });
    expect(e.estInjoignable).toBe(false);
  });

  it("utilise le message par défaut si le corps n'est pas du JSON", async () => {
    installerReseau({ 'GET /x': { statut: 502, texte: '<html>Bad gateway</html>' } });
    const e = await capter(appelerApi('/x'));
    expect(e.statut).toBe(502);
    expect(e.message).toBe(MESSAGE_PAR_DEFAUT);
  });

  it("utilise le message par défaut si le JSON n'a pas de message", async () => {
    installerReseau({ 'GET /x': { statut: 500, corps: {} } });
    expect((await capter(appelerApi('/x'))).message).toBe(MESSAGE_PAR_DEFAUT);
  });

  it('signale le serveur injoignable (statut 0) quand fetch lève', async () => {
    installerReseau({ 'GET /x': 'reseau' });
    const e = await capter(appelerApi('/x'));
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(0);
    expect(e.message).toBe(MESSAGE_INJOIGNABLE);
    expect(e.estInjoignable).toBe(true);
  });

  it('signale le serveur injoignable quand le délai est dépassé', async () => {
    installerReseau({ 'GET /x': 'suspendu' });
    const e = await capter(appelerApi('/x', { delaiMs: 20 }));
    expect(e.estInjoignable).toBe(true);
    expect(e.message).toBe(MESSAGE_INJOIGNABLE);
  });
});

describe('délai d’attente du blocage (429)', () => {
  it('remplit attenteSecondes depuis l’en-tête Retry-After', async () => {
    installerReseau({ 'POST /x': erreur(429, 'Bloqué', undefined, { 'Retry-After': '600' }) });
    const e = await capter(appelerApi('/x', { methode: 'POST', corps: {} }));
    expect(e.statut).toBe(429);
    expect(e.attenteSecondes).toBe(600);
  });

  it('laisse attenteSecondes absente sans en-tête Retry-After', async () => {
    installerReseau({ 'POST /x': erreur(429, 'Bloqué') });
    const e = await capter(appelerApi('/x', { methode: 'POST', corps: {} }));
    expect(e.attenteSecondes).toBeUndefined();
  });

  it('laisse attenteSecondes absente si Retry-After n’est pas un entier', async () => {
    installerReseau({ 'POST /x': erreur(429, 'Bloqué', undefined, { 'Retry-After': 'bientôt' }) });
    const e = await capter(appelerApi('/x', { methode: 'POST', corps: {} }));
    expect(e.attenteSecondes).toBeUndefined();
  });
});

describe('revue #32', () => {
  it('transforme une réponse 2xx illisible (portail captif) en ErreurApi', async () => {
    installerReseau({ 'GET /x': { statut: 200, texte: '<html>Wi-Fi</html>' } });
    const e = await capter(appelerApi('/x'));
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(200);
    expect(e.message).toBe(MESSAGE_PAR_DEFAUT);
  });

  describe('hors développement', () => {
    const global_ = globalThis as unknown as { __DEV__: boolean };
    const dev = global_.__DEV__;
    afterEach(() => {
      global_.__DEV__ = dev;
    });
    it('refuse une URL en clair (http)', () => {
      global_.__DEV__ = false;
      expect(() => urlApi()).toThrow();
    });
    it('accepte une URL https', () => {
      global_.__DEV__ = false;
      process.env.EXPO_PUBLIC_API_URL = 'https://api.exemple.test/';
      expect(urlApi()).toBe('https://api.exemple.test');
    });
  });
});
