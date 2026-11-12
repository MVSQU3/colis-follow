import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErreurApi } from '../api/client';
import { CLIENT, erreur, installerReseau, session, UTILISATEUR } from '../test/reseau';
import { creerGestionnaireSession } from './gestionnaireSession';

afterEach(() => vi.unstubAllGlobals());
const IDS = { telephone: '+2250707070707', motDePasse: 'motdepasse1' };
const non401 = erreur(401, 'Authentification requise.');
const rejeu = (corps: unknown) => (a: { entetes: Record<string, string> }) =>
  a.entetes.authorization === 'Bearer jeton-2' ? { corps } : non401;

describe('gestionnaire de session', () => {
  it('restaure la session via le renouvellement', async () => {
    installerReseau({ 'POST /auth/renouvellement': session() });
    const g = creerGestionnaireSession();
    expect(await g.restaurer()).toEqual(UTILISATEUR);
    expect(g.utilisateur()).toEqual(UTILISATEUR);
  });

  it('restaurer renvoie null sans lever sur un 401', async () => {
    installerReseau({
      'POST /auth/renouvellement': erreur(401, 'Session expirée ou invalide. Reconnectez-vous.'),
    });
    const g = creerGestionnaireSession();
    expect(await g.restaurer()).toBeNull();
    expect(g.utilisateur()).toBeNull();
  });

  it('deux restaurations simultanées ne font qu’un renouvellement', async () => {
    const r = installerReseau({ 'POST /auth/renouvellement': session() });
    const g = creerGestionnaireSession();
    await Promise.all([g.restaurer(), g.restaurer()]);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });

  it('connecte un transitaire et notifie les abonnés', async () => {
    installerReseau({ 'POST /auth/connexion': session() });
    const g = creerGestionnaireSession();
    const ecouteur = vi.fn();
    g.abonner(ecouteur);
    expect(await g.connecter(IDS)).toEqual(UTILISATEUR);
    expect(ecouteur).toHaveBeenCalled();
  });

  it('un abonné désabonné n’est plus notifié', async () => {
    installerReseau({ 'POST /auth/connexion': session() });
    const g = creerGestionnaireSession();
    const ecouteur = vi.fn();
    g.abonner(ecouteur)();
    await g.connecter(IDS);
    expect(ecouteur).not.toHaveBeenCalled();
  });

  it('relaie le message de l’API sur une connexion refusée', async () => {
    installerReseau({
      'POST /auth/connexion': erreur(401, 'Téléphone ou mot de passe incorrect.'),
    });
    const g = creerGestionnaireSession();
    const e = (await g.connecter(IDS).catch((x: unknown) => x)) as ErreurApi;
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.message).toBe('Téléphone ou mot de passe incorrect.');
    expect(g.utilisateur()).toBeNull();
  });

  it('inscrit avec le rôle TRANSITAIRE', async () => {
    const r = installerReseau({ 'POST /auth/inscription': { ...session(), statut: 201 } });
    const g = creerGestionnaireSession();
    await g.inscrire({ nom: 'Awa', nomEntreprise: 'Awa Fret', ...IDS });
    expect(r.journal[0]!.corps).toEqual({
      role: 'TRANSITAIRE',
      nom: 'Awa',
      nomEntreprise: 'Awa Fret',
      ...IDS,
    });
    expect(g.utilisateur()).toEqual(UTILISATEUR);
  });

  it('refuse un compte CLIENT à la connexion et le déconnecte', async () => {
    const r = installerReseau({
      'POST /auth/connexion': session(CLIENT),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    const e = (await g.connecter(IDS).catch((x: unknown) => x)) as ErreurApi;
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(403);
    expect(e.message).toBe('Cet espace est réservé aux transitaires.');
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);
    expect(g.utilisateur()).toBeNull();
  });

  it('refuse un compte CLIENT à la restauration', async () => {
    const r = installerReseau({
      'POST /auth/renouvellement': session(CLIENT),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    expect(await g.restaurer()).toBeNull();
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);
    expect(g.utilisateur()).toBeNull();
  });

  it('requeteProtegee ajoute le jeton obtenu à la connexion', async () => {
    const r = installerReseau({
      'POST /auth/connexion': session(UTILISATEUR, 'jeton-1'),
      'GET /transitaire/colis': { corps: [] },
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    await g.requeteProtegee('/transitaire/colis');
    expect(r.appels('GET /transitaire/colis')[0]!.entetes.authorization).toBe('Bearer jeton-1');
  });

  it('sur 401, renouvelle une fois et rejoue avec le nouveau jeton', async () => {
    const r = installerReseau({
      'POST /auth/connexion': session(UTILISATEUR, 'jeton-1'),
      'POST /auth/renouvellement': session(UTILISATEUR, 'jeton-2'),
      'GET /transitaire/colis': rejeu(['ok']),
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    expect(await g.requeteProtegee('/transitaire/colis')).toEqual(['ok']);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
    expect(r.appels('GET /transitaire/colis')).toHaveLength(2);
  });

  it('deux requêtes concurrentes en 401 ne provoquent qu’un renouvellement', async () => {
    const r = installerReseau({
      'POST /auth/connexion': session(UTILISATEUR, 'jeton-1'),
      'POST /auth/renouvellement': session(UTILISATEUR, 'jeton-2'),
      'GET /transitaire/a': rejeu('a'),
      'GET /transitaire/b': rejeu('b'),
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    const res = await Promise.all([
      g.requeteProtegee('/transitaire/a'),
      g.requeteProtegee('/transitaire/b'),
    ]);
    expect(res).toEqual(['a', 'b']);
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });

  it('si le renouvellement échoue, vide la session, notifie et lève 401', async () => {
    installerReseau({
      'POST /auth/connexion': session(),
      'POST /auth/renouvellement': erreur(401, 'Session expirée ou invalide. Reconnectez-vous.'),
      'GET /transitaire/colis': non401,
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    const ecouteur = vi.fn();
    g.abonner(ecouteur);
    const e = (await g.requeteProtegee('/transitaire/colis').catch((x: unknown) => x)) as ErreurApi;
    expect(e).toBeInstanceOf(ErreurApi);
    expect(e.statut).toBe(401);
    expect(g.utilisateur()).toBeNull();
    expect(ecouteur).toHaveBeenCalled();
  });

  it('déconnecter appelle l’API puis vide la session', async () => {
    const r = installerReseau({
      'POST /auth/connexion': session(),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    await g.deconnecter();
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);
    expect(g.utilisateur()).toBeNull();
  });

  it('déconnecter vide la session locale même si l’appel échoue', async () => {
    installerReseau({ 'POST /auth/connexion': session(), 'POST /auth/deconnexion': 'reseau' });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    await g.deconnecter().catch(() => {});
    expect(g.utilisateur()).toBeNull();
  });

  it('n’écrit jamais le jeton dans le stockage du navigateur', async () => {
    installerReseau({ 'POST /auth/connexion': session(UTILISATEUR, 'jeton-secret') });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    const tout = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(tout).not.toContain('jeton-secret');
  });
});

describe('sérialisation avec les autres onglets et la déconnexion', () => {
  it('renouvelle sous le verrou navigator.locks partagé entre onglets', async () => {
    const request = vi.fn((_nom: string, tache: () => Promise<unknown>) => tache());
    vi.stubGlobal('navigator', { locks: { request } });
    installerReseau({ 'POST /auth/renouvellement': session() });
    const g = creerGestionnaireSession();
    await g.restaurer();
    expect(request).toHaveBeenCalledWith('colis-follow:renouvellement', expect.any(Function));
  });

  it('se déconnecte sous le même verrou', async () => {
    const request = vi.fn((_nom: string, tache: () => Promise<unknown>) => tache());
    vi.stubGlobal('navigator', { locks: { request } });
    const r = installerReseau({
      'POST /auth/connexion': session(),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    await g.deconnecter();
    expect(request).toHaveBeenCalledTimes(1);
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);
  });

  it('attend la fin d’un renouvellement en cours avant de se déconnecter', async () => {
    let liberer: () => void = () => {};
    const attente = new Promise<void>((res) => (liberer = res));
    const r = installerReseau({
      'POST /auth/renouvellement': async () => {
        await attente;
        return session(UTILISATEUR, 'jeton-2');
      },
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    const restauration = g.restaurer();
    const deconnexion = g.deconnecter();
    await new Promise((res) => setTimeout(res, 10));
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(0);
    liberer();
    await Promise.all([restauration, deconnexion]);
    expect(r.journal.map((a) => a.chemin)).toEqual(['/auth/renouvellement', '/auth/deconnexion']);
    expect(g.utilisateur()).toBeNull();
  });
});

describe('déconnexion non confirmée par le serveur', () => {
  it('la restauration suivante termine la déconnexion sans rouvrir la session', async () => {
    installerReseau({ 'POST /auth/connexion': session(), 'POST /auth/deconnexion': 'reseau' });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    await expect(g.deconnecter()).rejects.toBeInstanceOf(ErreurApi);
    expect(g.utilisateur()).toBeNull();

    // Rechargement de la page (poste partagé) : le cookie serait encore valide.
    const r = installerReseau({
      'POST /auth/renouvellement': session(),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g2 = creerGestionnaireSession();
    expect(await g2.restaurer()).toBeNull();
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(0);
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);

    // Une fois la déconnexion confirmée, la restauration redevient normale.
    expect(await creerGestionnaireSession().restaurer()).toEqual(UTILISATEUR);
  });

  it('une déconnexion confirmée ne laisse aucun marqueur', async () => {
    const r = installerReseau({
      'POST /auth/connexion': session(),
      'POST /auth/deconnexion': { statut: 204 },
      'POST /auth/renouvellement': session(),
    });
    const g = creerGestionnaireSession();
    await g.connecter(IDS);
    await g.deconnecter();
    await creerGestionnaireSession().restaurer();
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(1);
  });
});
