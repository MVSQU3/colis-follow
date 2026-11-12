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

async function remplir(telephone: string, motDePasse: string) {
  await saisir(await screen.findByLabelText('Téléphone'), telephone);
  await saisir(screen.getByLabelText('Mot de passe'), motDePasse);
  await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
}

describe('Page de connexion', () => {
  it('affiche le formulaire en français avec un lien vers l’inscription', async () => {
    installerReseau({ 'POST /auth/renouvellement': SANS_SESSION });
    renderApp('/connexion');
    expect(await screen.findByRole('heading', { level: 1, name: 'Connexion' })).toBeInTheDocument();
    expect(screen.getByLabelText('Téléphone')).toBeInTheDocument();
    expect(screen.getByLabelText('Mot de passe')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Se connecter' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      '/inscription',
    );
  });

  it('refuse un formulaire invalide sans appeler l’API', async () => {
    const r = installerReseau({ 'POST /auth/renouvellement': SANS_SESSION });
    renderApp('/connexion');
    await remplir('abc', '');
    expect(await screen.findByText('Numéro de téléphone invalide.')).toBeInTheDocument();
    expect(screen.getByText('Le mot de passe est obligatoire.')).toBeInTheDocument();
    expect(r.appels('POST /auth/connexion')).toHaveLength(0);
  });

  it('envoie les identifiants avec X-Client web puis ouvre l’espace transitaire', async () => {
    const r = installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/connexion': session(),
    });
    renderApp('/connexion');
    await remplir('+2250707070707', 'motdepasse1');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' }),
    ).toBeInTheDocument();
    const appel = r.appels('POST /auth/connexion')[0]!;
    expect(appel.corps).toEqual({ telephone: '+2250707070707', motDePasse: 'motdepasse1' });
    expect(appel.entetes['x-client']).toBe('web');
  });

  it('revient à la page demandée après connexion', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/connexion': session(),
    });
    const { router } = renderApp('/connexion?retour=/');
    await remplir('+2250707070707', 'motdepasse1');
    await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' });
    expect(router.state.location.pathname).toBe('/');
  });

  it('affiche le message de l’API pour des identifiants incorrects', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/connexion': erreur(401, 'Téléphone ou mot de passe incorrect.'),
    });
    renderApp('/connexion');
    await remplir('+2250707070707', 'motdepasse1');
    expect(await screen.findByText('Téléphone ou mot de passe incorrect.')).toBeInTheDocument();
  });

  it('affiche le message de limitation après trop de tentatives', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/connexion': erreur(
        429,
        'Trop de tentatives de connexion. Réessayez dans 15 minutes.',
      ),
    });
    renderApp('/connexion');
    await remplir('+2250707070707', 'motdepasse1');
    expect(
      await screen.findByText('Trop de tentatives de connexion. Réessayez dans 15 minutes.'),
    ).toBeInTheDocument();
  });

  it('affiche l’erreur de champ renvoyée par l’API sous le champ', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/connexion': erreur(400, 'Requête invalide.', {
        telephone: 'Numéro de téléphone invalide.',
      }),
    });
    renderApp('/connexion');
    await remplir('+2250707070707', 'motdepasse1');
    expect(await screen.findByText('Numéro de téléphone invalide.')).toBeInTheDocument();
  });

  it('refuse un compte client avec le message dédié', async () => {
    installerReseau({
      'POST /auth/renouvellement': SANS_SESSION,
      'POST /auth/connexion': session({
        id: 'u2',
        nom: 'C',
        telephone: '+2250505050505',
        role: 'CLIENT',
        nomEntreprise: null,
      }),
      'POST /auth/deconnexion': { statut: 204 },
    });
    renderApp('/connexion');
    await remplir('+2250505050505', 'motdepasse1');
    expect(await screen.findByText('Cet espace est réservé aux transitaires.')).toBeInTheDocument();
  });
});
