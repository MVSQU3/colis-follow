import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Slot } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import AuthLayout from '../app/(auth)/_layout';
import ConnexionRoute from '../app/(auth)/connexion';
import ProtegeLayout from '../app/(protege)/_layout';
import ProtegeIndex from '../app/(protege)/index';
import {
  installerReseau,
  reponseAuth,
  reponseAuthTransitaire,
  restaurerReseau,
} from '../test/reseau';
import { Fournisseurs } from '../test/aide';

const CLE = 'colis-follow.jeton-renouvellement';

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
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

describe('gardes de navigation', () => {
  it('déconnecté sur « / » : renvoie vers l’écran de connexion', async () => {
    installerReseau({});
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('Se connecter')).toBeTruthy();
    expect(screen).toHavePathname('/connexion');
  });

  it('connecté sur « /connexion » : renvoie vers l’accueil', async () => {
    await SecureStore.setItemAsync(CLE, 'r0');
    installerReseau({ 'POST /auth/renouvellement': reponseAuth('a1', 'r1') });
    await renderRouter(routes, { initialUrl: '/connexion' });
    expect(await screen.findByTestId('accueil')).toBeTruthy();
    expect(screen).toHavePathname('/');
  });

  it('serveur injoignable au démarrage : message et bouton « Réessayer »', async () => {
    await SecureStore.setItemAsync(CLE, 'r0');
    installerReseau({ 'POST /auth/renouvellement': 'reseau' });
    await renderRouter(routes, { initialUrl: '/' });
    expect(
      await screen.findByText('Impossible de joindre le serveur. Vérifiez votre connexion.'),
    ).toBeTruthy();
    expect(screen.getByText('Réessayer')).toBeTruthy();
  });

  it('« Réessayer » relance la restauration et ouvre l’accueil quand le serveur répond', async () => {
    await SecureStore.setItemAsync(CLE, 'r0');
    const r = installerReseau({
      'POST /auth/renouvellement': (_a, n) => (n === 1 ? 'reseau' : reponseAuth('a1', 'r1')),
    });
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByText('Réessayer'));
    expect(await screen.findByTestId('accueil')).toBeTruthy();
    expect(r.appels('POST /auth/renouvellement')).toHaveLength(2);
  });

  it('« Se déconnecter » révoque la session, vide SecureStore et renvoie à la connexion', async () => {
    await SecureStore.setItemAsync(CLE, 'r0');
    const r = installerReseau({
      'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(await screen.findByText('Se déconnecter'));
    await waitFor(() => expect(r.appels('POST /auth/deconnexion')).toHaveLength(1));
    expect(r.appels('POST /auth/deconnexion')[0]!.corps).toEqual({ jetonRenouvellement: 'r1' });
    expect(await SecureStore.getItemAsync(CLE)).toBeNull();
    expect(await screen.findByText('Se connecter')).toBeTruthy();
  });

  it('un transitaire qui se connecte reste sur la connexion avec l’alerte, SecureStore vide', async () => {
    installerReseau({
      'POST /auth/connexion': reponseAuthTransitaire('aT', 'rT'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    await renderRouter(routes, { initialUrl: '/connexion' });
    await fireEvent.changeText(await screen.findByLabelText('Téléphone'), '+2250101010101');
    await fireEvent.changeText(screen.getByLabelText('Mot de passe'), 'secret123');
    await fireEvent.press(screen.getByText('Se connecter'));
    expect(await screen.findByText('Cette application est réservée aux clients.')).toBeTruthy();
    expect(screen).toHavePathname('/connexion');
    expect(await SecureStore.getItemAsync(CLE)).toBeNull();
  });
});
