import { afterEach, describe, expect, it, vi } from 'vitest';
import { erreur, installerReseau } from '../test/reseau';
import { appelerApi, ErreurApi } from './client';

afterEach(() => vi.unstubAllGlobals());

describe('client API', () => {
  it('envoie X-Client web, les cookies et le corps JSON', async () => {
    const r = installerReseau({ 'POST /x': { corps: { ok: 1 } } });
    const res = await appelerApi('/x', { methode: 'POST', corps: { a: 1 } });
    expect(res).toEqual({ ok: 1 });
    const a = r.journal[0]!;
    expect(a.entetes['x-client']).toBe('web');
    expect(a.entetes['content-type']).toContain('application/json');
    expect(a.credentials).toBe('include');
    expect(a.corps).toEqual({ a: 1 });
  });

  it('ajoute le jeton Bearer quand il est fourni', async () => {
    const r = installerReseau({ 'GET /x': {} });
    await appelerApi('/x', { jeton: 'abc' });
    expect(r.journal[0]!.entetes.authorization).toBe('Bearer abc');
  });

  it('n’envoie pas d’autorisation sans jeton', async () => {
    const r = installerReseau({ 'GET /x': {} });
    await appelerApi('/x');
    expect(r.journal[0]!.entetes.authorization).toBeUndefined();
  });

  it('renvoie undefined pour une réponse 204', async () => {
    installerReseau({ 'POST /x': { statut: 204 } });
    expect(await appelerApi('/x', { methode: 'POST' })).toBeUndefined();
  });

  it('lève une ErreurApi avec statut, message et champs', async () => {
    installerReseau({
      'POST /x': erreur(400, 'Invalide', { telephone: 'Numéro de téléphone invalide.' }),
    });
    const e = (await appelerApi('/x', { methode: 'POST' }).catch((x: unknown) => x)) as ErreurApi;
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(400);
    expect(e.message).toBe('Invalide');
    expect(e.champs).toEqual({ telephone: 'Numéro de téléphone invalide.' });
  });

  it('utilise un message par défaut si le serveur n’en donne pas', async () => {
    installerReseau({ 'GET /x': { statut: 500, corps: {} } });
    const e = (await appelerApi('/x').catch((x: unknown) => x)) as ErreurApi;
    expect(e.message).toBe('Une erreur est survenue. Réessayez.');
  });

  it('signale une erreur réseau avec le statut 0', async () => {
    installerReseau({ 'GET /x': 'reseau' });
    const e = (await appelerApi('/x').catch((x: unknown) => x)) as ErreurApi;
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(0);
    expect(e.message).toBe('Impossible de joindre le serveur. Vérifiez votre connexion.');
  });
});
