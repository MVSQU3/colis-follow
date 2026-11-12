import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { erreur, installerReseau, session, UTILISATEUR } from '../test/reseau';

afterEach(() => vi.unstubAllGlobals());

const SANS_SESSION = erreur(401, 'Session expirée ou invalide. Reconnectez-vous.');

describe('Protection des pages', () => {
  it('redirige vers la connexion quand le renouvellement est refusé', async () => {
    installerReseau({ 'POST /auth/renouvellement': SANS_SESSION });
    const { router } = renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Connexion' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/connexion');
  });

  it('ne redirige pas tant que la session est en cours de restauration', async () => {
    let liberer: () => void = () => {};
    const attente = new Promise<void>((res) => (liberer = res));
    installerReseau({
      'POST /auth/renouvellement': async () => {
        await attente;
        return session();
      },
    });
    const { router } = renderApp('/');
    await new Promise((r) => setTimeout(r, 20));
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('heading', { level: 1, name: 'Connexion' })).not.toBeInTheDocument();
    liberer();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' }),
    ).toBeInTheDocument();
  });

  it('restaure la session au chargement sans repasser par la connexion', async () => {
    installerReseau({ 'POST /auth/renouvellement': session() });
    const { router } = renderApp('/');
    await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' });
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByText(UTILISATEUR.nom)).toBeInTheDocument();
  });

  it('ramène à la page initiale après la connexion', async () => {
    let connecte = false;
    installerReseau({
      'POST /auth/renouvellement': () => (connecte ? session() : SANS_SESSION),
      'POST /auth/connexion': () => {
        connecte = true;
        return session();
      },
    });
    const { router } = renderApp('/');
    await userEvent.type(await screen.findByLabelText('Téléphone'), '+2250707070707');
    await userEvent.type(screen.getByLabelText('Mot de passe'), 'motdepasse1');
    await userEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Espace transitaire' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('déconnecte et renvoie vers la connexion', async () => {
    const r = installerReseau({
      'POST /auth/renouvellement': session(),
      'POST /auth/deconnexion': { statut: 204 },
    });
    const { router } = renderApp('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/connexion'));
    expect(r.appels('POST /auth/deconnexion')).toHaveLength(1);
    expect(await screen.findByRole('heading', { level: 1, name: 'Connexion' })).toBeInTheDocument();
  });
});
