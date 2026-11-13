import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';

import ConnexionEcran from '../ecrans/ConnexionEcran';
import InscriptionEcran from '../ecrans/InscriptionEcran';
import {
  erreur,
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

const rendre = async (ecran: ReactElement) => await render(<Fournisseurs>{ecran}</Fournisseurs>);

async function remplir(valeurs: Record<string, string>) {
  for (const [libelle, v] of Object.entries(valeurs)) {
    await fireEvent.changeText(screen.getByLabelText(libelle), v);
  }
}

describe('écran de connexion', () => {
  it('affiche Téléphone, Mot de passe (masqué), le bouton et le lien vers l’inscription', async () => {
    await rendre(<ConnexionEcran />);
    expect(screen.getByLabelText('Téléphone')).toBeTruthy();
    expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(true);
    expect(screen.getByText('Se connecter')).toBeTruthy();
    expect(screen.getByText('Créer un compte')).toBeTruthy();
  });

  it('un mot de passe vide est refusé sous le champ sans appel réseau', async () => {
    const r = installerReseau({});
    await rendre(<ConnexionEcran />);
    await remplir({ Téléphone: '+2250505050505' });
    await fireEvent.press(screen.getByText('Se connecter'));
    expect(await screen.findByText('Le mot de passe est obligatoire.')).toBeTruthy();
    expect(r.journal).toHaveLength(0);
  });

  it('envoie le téléphone et le mot de passe saisis', async () => {
    const r = installerReseau({ 'POST /auth/connexion': reponseAuth('a1', 'r1') });
    await rendre(<ConnexionEcran />);
    await remplir({ Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Se connecter'));
    await waitFor(() => expect(r.appels('POST /auth/connexion')).toHaveLength(1));
    expect(r.journal[0]!.corps).toEqual({ telephone: '+2250505050505', motDePasse: 'secret123' });
  });

  it('affiche l’erreur 401 sous le mot de passe', async () => {
    installerReseau({
      'POST /auth/connexion': erreur(401, 'Téléphone ou mot de passe incorrect.'),
    });
    await rendre(<ConnexionEcran />);
    await remplir({ Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Se connecter'));
    expect(await screen.findByText('Téléphone ou mot de passe incorrect.')).toBeTruthy();
  });

  it('affiche le blocage après 5 échecs (429) sous le mot de passe', async () => {
    const message = 'Trop de tentatives de connexion. Réessayez dans 15 minutes.';
    installerReseau({ 'POST /auth/connexion': erreur(429, message) });
    await rendre(<ConnexionEcran />);
    await remplir({ Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Se connecter'));
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('refuse un transitaire : alerte et aucun jeton conservé', async () => {
    installerReseau({
      'POST /auth/connexion': reponseAuthTransitaire('aT', 'rT'),
      'POST /auth/deconnexion': { statut: 204 },
    });
    await rendre(<ConnexionEcran />);
    await remplir({ Téléphone: '+2250101010101', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Se connecter'));
    expect(await screen.findByText('Cette application est réservée aux clients.')).toBeTruthy();
    expect(await SecureStore.getItemAsync(CLE)).toBeNull();
  });

  it('serveur injoignable : alerte « Impossible de joindre le serveur »', async () => {
    installerReseau({ 'POST /auth/connexion': 'reseau' });
    await rendre(<ConnexionEcran />);
    await remplir({ Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Se connecter'));
    expect(
      await screen.findByText('Impossible de joindre le serveur. Vérifiez votre connexion.'),
    ).toBeTruthy();
  });

  it('le bouton principal a une cible tactile d’au moins 48 dp', async () => {
    await rendre(<ConnexionEcran />);
    const bouton = screen.getByRole('button', { name: 'Se connecter' });
    expect(StyleSheet.flatten(bouton.props.style).minHeight).toBeGreaterThanOrEqual(48);
  });
});

describe('écran d’inscription', () => {
  it('affiche Nom, Téléphone, Mot de passe, le bouton et le lien vers la connexion', async () => {
    await rendre(<InscriptionEcran />);
    for (const l of ['Nom', 'Téléphone', 'Mot de passe']) {
      expect(screen.getByLabelText(l)).toBeTruthy();
    }
    expect(screen.getByText('Créer mon compte')).toBeTruthy();
    expect(screen.getByText("J'ai déjà un compte")).toBeTruthy();
  });

  it('refuse un mot de passe de moins de 8 caractères sans appel réseau', async () => {
    const r = installerReseau({});
    await rendre(<InscriptionEcran />);
    await remplir({ Nom: 'Awa', Téléphone: '+2250505050505', 'Mot de passe': 'court' });
    await fireEvent.press(screen.getByText('Créer mon compte'));
    expect(
      await screen.findByText('Le mot de passe doit contenir au moins 8 caractères.'),
    ).toBeTruthy();
    expect(r.journal).toHaveLength(0);
  });

  it('envoie le rôle CLIENT et ouvre la session', async () => {
    const r = installerReseau({
      'POST /auth/inscription': { ...reponseAuth('a1', 'r1'), statut: 201 },
    });
    await rendre(<InscriptionEcran />);
    await remplir({ Nom: 'Awa', Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Créer mon compte'));
    await waitFor(() => expect(r.appels('POST /auth/inscription')).toHaveLength(1));
    expect(r.journal[0]!.corps).toMatchObject({ role: 'CLIENT', nom: 'Awa' });
    await waitFor(async () => expect(await SecureStore.getItemAsync(CLE)).toBe('r1'));
  });

  it('affiche « numéro déjà utilisé » (409) sous le téléphone', async () => {
    installerReseau({
      'POST /auth/inscription': erreur(409, 'Ce numéro de téléphone est déjà utilisé.'),
    });
    await rendre(<InscriptionEcran />);
    await remplir({ Nom: 'Awa', Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Créer mon compte'));
    expect(await screen.findByText('Ce numéro de téléphone est déjà utilisé.')).toBeTruthy();
  });

  it('affiche les erreurs de champs de l’API (400) sous chaque champ', async () => {
    installerReseau({
      'POST /auth/inscription': erreur(400, 'Invalide', {
        nom: 'Nom côté serveur.',
        motDePasse: 'Mot de passe côté serveur.',
      }),
    });
    await rendre(<InscriptionEcran />);
    await remplir({ Nom: 'Awa', Téléphone: '+2250505050505', 'Mot de passe': 'secret123' });
    await fireEvent.press(screen.getByText('Créer mon compte'));
    expect(await screen.findByText('Nom côté serveur.')).toBeTruthy();
    expect(screen.getByText('Mot de passe côté serveur.')).toBeTruthy();
  });

  it('le bouton principal a une cible tactile d’au moins 48 dp', async () => {
    await rendre(<InscriptionEcran />);
    const bouton = screen.getByRole('button', { name: 'Créer mon compte' });
    expect(StyleSheet.flatten(bouton.props.style).minHeight).toBeGreaterThanOrEqual(48);
  });
});
