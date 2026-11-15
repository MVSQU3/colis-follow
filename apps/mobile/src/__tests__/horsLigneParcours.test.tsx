import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import AuthLayout from '../app/(auth)/_layout';
import ConnexionRoute from '../app/(auth)/connexion';
import ProtegeLayout from '../app/(protege)/_layout';
import ProtegeIndex from '../app/(protege)/index';
import { clesDuCache, HEURE_AFFICHEE, semerListe } from '../test/cache';
import { Fournisseurs } from '../test/aide';
import { definirReseau, HORS_LIGNE, reinitialiserReseau } from '../test/etatReseau';
import { installerReseau, reponseAuth, restaurerReseau, UTILISATEUR } from '../test/reseau';

const CLE_JETON = 'colis-follow.jeton-renouvellement';
const CLE_UTILISATEUR = 'colis-follow.utilisateur';

const colis = (codeSuivi: string) => ({
  id: `id-${codeSuivi}`,
  codeSuivi,
  statut: 'EN_TRANSIT',
  mode: 'MARITIME',
  identifiantTransport: null,
  entrepriseTransitaire: 'Fret Express',
  datePrevueInitiale: '2026-11-01',
  datePrevueCourante: '2026-11-05',
  creeLe: '2026-10-01T10:00:00.000Z',
  livreLe: null,
  retard: { enRetard: false, joursRetard: 0, retardCumuleJours: 0 },
});

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  reinitialiserReseau();
  await AsyncStorage.clear();
  (SecureStore as unknown as { __vider: () => void }).__vider();
});
afterEach(restaurerReseau);

function Racine() {
  return (
    <Fournisseurs>
      <Slot />
    </Fournisseurs>
  );
}

const routes = {
  _layout: Racine,
  '(auth)/_layout': AuthLayout,
  '(auth)/connexion': ConnexionRoute,
  '(protege)/_layout': ProtegeLayout,
  '(protege)/index': ProtegeIndex,
};

const compteConnu = async () => {
  await SecureStore.setItemAsync(CLE_JETON, 'r0');
  await SecureStore.setItemAsync(CLE_UTILISATEUR, JSON.stringify(UTILISATEUR));
};

describe('ouverture de l’app sans réseau avec un compte connu', () => {
  it('serveur injoignable + cache : l’accueil s’affiche avec les colis du cache et le bandeau', async () => {
    await compteConnu();
    await semerListe('u2', [colis('AAAAAAAA22')]);
    await definirReseau(HORS_LIGNE);
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByTestId('accueil')).toBeTruthy();
    expect(await screen.findByText('AAAAAAAA22')).toBeTruthy();
    expect(screen.getByTestId('bandeau-hors-ligne')).toHaveTextContent(
      `Dernière mise à jour le ${HEURE_AFFICHEE}`,
      { exact: false },
    );
    expect(screen.queryByText('Connexion impossible')).toBeNull();
  });

  it('hors ligne sur l’accueil : la saisie d’un code est désactivée', async () => {
    await compteConnu();
    await semerListe('u2', [colis('AAAAAAAA22')]);
    await definirReseau(HORS_LIGNE);
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await renderRouter(routes, { initialUrl: '/' });
    expect((await screen.findByLabelText('Code de suivi')).props.editable).toBe(false);
    expect(screen.getByText('Connexion requise pour ajouter un colis')).toBeTruthy();
  });

  it('le cache d’un autre compte n’est pas affiché : pas de colis', async () => {
    await compteConnu();
    await semerListe('autre-compte', [colis('AAAAAAAA22')]);
    await definirReseau(HORS_LIGNE);
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await renderRouter(routes, { initialUrl: '/' });
    await screen.findByTestId('accueil');
    expect(screen.queryByText('AAAAAAAA22')).toBeNull();
  });

  it('sans compte connu : « Connexion impossible » comme avant, même avec un cache en place', async () => {
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    await semerListe('u2', [colis('AAAAAAAA22')]);
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Connexion impossible')).toBeTruthy();
    expect(screen.getByText('Réessayer')).toBeTruthy();
    expect(screen.queryByText('AAAAAAAA22')).toBeNull();
  });
});

describe('critère 4 : le cache est vidé à la déconnexion', () => {
  it('« Se déconnecter » supprime les caches et le compte persisté, le thème reste', async () => {
    await SecureStore.setItemAsync(CLE_JETON, 'r0');
    await AsyncStorage.setItem('ui-kit-theme', '{"mode":"dark"}');
    installerReseau({
      'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
      'GET /client/colis/en-attente': { corps: { nombre: 0 } },
      'GET /client/colis?page=1': {
        corps: { elements: [colis('AAAAAAAA22')], total: 1, page: 1, parPage: 20 },
      },
      'POST /auth/deconnexion': { statut: 204 },
    });
    await renderRouter(routes, { initialUrl: '/' });
    await screen.findByText('AAAAAAAA22');
    await waitFor(async () => expect((await clesDuCache()).length).toBeGreaterThan(0));
    await fireEvent.press(screen.getByText('Se déconnecter'));
    await screen.findByText('Se connecter');
    expect(await clesDuCache()).toEqual([]);
    expect(await SecureStore.getItemAsync(CLE_UTILISATEUR)).toBeNull();
    expect(await AsyncStorage.getItem('ui-kit-theme')).toBe('{"mode":"dark"}');
  });
});
