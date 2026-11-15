import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import {
  erreur,
  installerReseau,
  reponseAuth,
  reponseAuthTransitaire,
  restaurerReseau,
  UTILISATEUR,
} from '../test/reseau';
import { clesDuCache, semerDetail, semerListe } from '../test/cache';
import { creerGestionnaireSession } from './gestionnaireSession';

const CLE_JETON = 'colis-follow.jeton-renouvellement';
const CLE_UTILISATEUR = 'colis-follow.utilisateur';

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  (SecureStore as unknown as { __vider: () => void }).__vider();
  await AsyncStorage.clear();
});
afterEach(restaurerReseau);

const semerCaches = async () => {
  await semerListe('u2', [{ id: 'c1' }]);
  await semerDetail('u2', 'c1', { colis: { id: 'c1' }, historique: [], reports: [] });
  await AsyncStorage.setItem('ui-kit-theme', '{"mode":"dark"}');
};
const verifierCachesVides = async () => {
  expect(await clesDuCache()).toEqual([]);
  expect(await AsyncStorage.getItem('ui-kit-theme')).toBe('{"mode":"dark"}');
};

describe('compte persisté pour l’ouverture hors connexion', () => {
  it('l’ouverture de session par connexion enregistre le compte dans SecureStore', async () => {
    installerReseau({ 'POST /auth/connexion': reponseAuth('a1', 'r1') });
    const g = creerGestionnaireSession();
    await g.connecter({ telephone: UTILISATEUR.telephone, motDePasse: 'secret123' });
    expect(JSON.parse((await SecureStore.getItemAsync(CLE_UTILISATEUR))!)).toEqual(UTILISATEUR);
  });

  it('la restauration réussie enregistre le compte reçu', async () => {
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    installerReseau({ 'POST /auth/renouvellement': reponseAuth('a1', 'r1') });
    const g = creerGestionnaireSession();
    await g.restaurer();
    expect(JSON.parse((await SecureStore.getItemAsync(CLE_UTILISATEUR))!)).toEqual(UTILISATEUR);
  });

  it('serveur injoignable au démarrage : état « injoignable » mais compte connu', async () => {
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    await SecureStore.setItemAsync(CLE_UTILISATEUR, JSON.stringify(UTILISATEUR));
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    const g = creerGestionnaireSession();
    await expect(g.restaurer()).resolves.toBe('injoignable');
    expect(g.utilisateur()).toEqual(UTILISATEUR);
  });

  it('serveur injoignable sans compte persisté : aucun compte connu', async () => {
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    const g = creerGestionnaireSession();
    await expect(g.restaurer()).resolves.toBe('injoignable');
    expect(g.utilisateur()).toBeNull();
  });

  it('un compte persisté illisible est ignoré', async () => {
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    await SecureStore.setItemAsync(CLE_UTILISATEUR, '{pas du json');
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    const g = creerGestionnaireSession();
    await expect(g.restaurer()).resolves.toBe('injoignable');
    expect(g.utilisateur()).toBeNull();
  });

  it('un serveur injoignable ne vide pas le cache', async () => {
    await semerCaches();
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    await SecureStore.setItemAsync(CLE_UTILISATEUR, JSON.stringify(UTILISATEUR));
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await creerGestionnaireSession().restaurer();
    expect((await clesDuCache()).length).toBe(2);
  });
});

describe('critère 4 : le cache est vidé quand la session se ferme', () => {
  const ouvrir = async () => {
    installerReseau({
      'POST /auth/connexion': reponseAuth('a1', 'r1'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    await g.connecter({ telephone: UTILISATEUR.telephone, motDePasse: 'secret123' });
    await semerCaches();
    return g;
  };

  it('la déconnexion efface le compte persisté et vide le cache (le thème survit)', async () => {
    const g = await ouvrir();
    await g.deconnecter();
    expect(await SecureStore.getItemAsync(CLE_UTILISATEUR)).toBeNull();
    await verifierCachesVides();
  });

  it('la déconnexion vide aussi le cache quand la révocation échoue faute de réseau', async () => {
    installerReseau({
      'POST /auth/connexion': reponseAuth('a1', 'r1'),
      'POST /auth/deconnexion': 'reseau',
    });
    const g = creerGestionnaireSession();
    await g.connecter({ telephone: UTILISATEUR.telephone, motDePasse: 'secret123' });
    await semerCaches();
    await g.deconnecter();
    expect(await SecureStore.getItemAsync(CLE_UTILISATEUR)).toBeNull();
    await verifierCachesVides();
  });

  it.each([400, 401])(
    'session perdue au renouvellement (%i) : compte effacé et cache vidé',
    async (statut) => {
      await semerCaches();
      await SecureStore.setItemAsync(CLE_JETON, 'r0');
      await SecureStore.setItemAsync(CLE_UTILISATEUR, JSON.stringify(UTILISATEUR));
      installerReseau({ 'POST /auth/renouvellement': erreur(statut, 'Expiré') });
      const g = creerGestionnaireSession();
      await expect(g.restaurer()).resolves.toBe('deconnecte');
      expect(await SecureStore.getItemAsync(CLE_UTILISATEUR)).toBeNull();
      await verifierCachesVides();
    },
  );

  it('sans jeton au démarrage : compte gardé et cache restés d’avant sont effacés', async () => {
    await semerCaches();
    await SecureStore.setItemAsync(CLE_UTILISATEUR, JSON.stringify(UTILISATEUR));
    installerReseau({});
    const g = creerGestionnaireSession();
    await expect(g.restaurer()).resolves.toBe('deconnecte');
    expect(await SecureStore.getItemAsync(CLE_UTILISATEUR)).toBeNull();
    await verifierCachesVides();
  });

  it('un compte non client refusé : aucun compte persisté et cache vidé', async () => {
    await semerCaches();
    installerReseau({
      'POST /auth/connexion': reponseAuthTransitaire('aT', 'rT'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const g = creerGestionnaireSession();
    await expect(
      g.connecter({ telephone: '+2250101010101', motDePasse: 'secret123' }),
    ).rejects.toMatchObject({ statut: 403 });
    expect(await SecureStore.getItemAsync(CLE_UTILISATEUR)).toBeNull();
    await verifierCachesVides();
  });
});
