import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { erreur, installerReseau, session } from '../test/reseau';
import { renderApp } from '../test/renderApp';

afterEach(() => vi.unstubAllGlobals());

const SANS_SESSION = erreur(401, 'Session expirée ou invalide. Reconnectez-vous.');

/** userEvent.type refuse une chaîne vide : on ne saisit que les valeurs non vides. */
async function saisir(champ: HTMLElement, valeur: string) {
  if (valeur) await userEvent.type(champ, valeur);
}

async function remplir(v: { nom?: string; entreprise?: string; tel?: string; mdp?: string }) {
  await saisir(await screen.findByLabelText('Nom'), v.nom ?? '');
  await saisir(screen.getByLabelText('Entreprise'), v.entreprise ?? '');
  await saisir(screen.getByLabelText('Téléphone'), v.tel ?? '');
  await saisir(screen.getByLabelText('Mot de passe'), v.mdp ?? '');
  await userEvent.click(screen.getByRole('button', { name: 'Créer mon compte' }));
}
const VALIDE = { nom: 'Awa', entreprise: 'Awa Fret', tel: '+2250707070707', mdp: 'motdepasse1' };

describe('Page d’inscription', () => {
  it('affiche le formulaire en français avec un lien vers la connexion', async () => {
    installerReseau({ 'POST /auth/renouvellement': SANS_SESSION });
    renderApp('/inscription');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Créer un compte transitaire' }),
    ).toBeInTheDocument();
    for (const l of ['Nom', 'Entreprise', 'Téléphone', 'Mot de passe']) {
      expect(screen.getByLabelText(l)).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: /connecter/ })).toHaveAttribute('href', '/connexion');
  });

  it('affiche les erreurs de validation sous les champs sans appeler l’API', async () => {
    const r = installerReseau({ 'POST /auth/renouvellement': SANS_SESSION });
    renderApp('/inscription');
    await remplir({ tel: 'abc', mdp: 'court' });
    expect(await screen.findByText('Le nom est obligatoire.')).toBeInTheDocument();
    expect(
      screen.getByText('Le nom de l’entreprise est obligatoire pour un transitaire.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Numéro de téléphone invalide.')).toBeInTheDocument();
    expect(
      screen.getByText('Le mot de passe doit contenir au moins 8 caractères.'),
    ).toBeInTheDocument();
    expect(r.appels('POST /auth/inscription')).toHaveLength(0);
  });

  it('envoie le rôle TRANSITAIRE et X-Client web puis ouvre l’espace transitaire', async () => {
    const r = installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/inscription': { ...session(), statut: 201 },
    });
    renderApp('/inscription');
    await remplir(VALIDE);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' }),
    ).toBeInTheDocument();
    const appel = r.appels('POST /auth/inscription')[0]!;
    expect(appel.corps).toEqual({
      role: 'TRANSITAIRE',
      nom: 'Awa',
      nomEntreprise: 'Awa Fret',
      telephone: '+2250707070707',
      motDePasse: 'motdepasse1',
    });
    expect(appel.entetes['x-client']).toBe('web');
  });

  it('affiche le conflit 409 sous le champ Téléphone', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/inscription': erreur(409, 'Ce numéro de téléphone est déjà utilisé.'),
    });
    renderApp('/inscription');
    await remplir(VALIDE);
    const msg = await screen.findByText('Ce numéro de téléphone est déjà utilisé.');
    expect(msg).toBeInTheDocument();
    expect(screen.getByLabelText('Téléphone')).toHaveAccessibleDescription(
      'Ce numéro de téléphone est déjà utilisé.',
    );
  });

  it('affiche les erreurs de champs renvoyées par l’API sous le bon champ', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/inscription': erreur(400, 'Requête invalide.', {
        telephone: 'Numéro de téléphone invalide.',
      }),
    });
    renderApp('/inscription');
    await remplir(VALIDE);
    expect(await screen.findByLabelText('Téléphone')).toHaveAccessibleDescription(
      'Numéro de téléphone invalide.',
    );
  });

  it('affiche les autres erreurs dans un bandeau d’alerte', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/inscription': erreur(500, 'Une erreur est survenue. Réessayez.'),
    });
    renderApp('/inscription');
    await remplir(VALIDE);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Une erreur est survenue. Réessayez.',
    );
  });
});
