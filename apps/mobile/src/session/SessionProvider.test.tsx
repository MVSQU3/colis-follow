import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { UTILISATEUR } from '../test/reseau';
import type { EtatSession, GestionnaireSession } from './gestionnaireSession';
import { SessionProvider } from './SessionProvider';
import { useSession } from './useSession';

function faux(final: EtatSession): GestionnaireSession {
  let etat: EtatSession = 'chargement';
  const ecouteurs = new Set<() => void>();
  return {
    etat: () => etat,
    utilisateur: () => (etat === 'connecte' ? UTILISATEUR : null),
    abonner: (e) => {
      ecouteurs.add(e);
      return () => ecouteurs.delete(e);
    },
    restaurer: jest.fn(async () => {
      etat = final;
      ecouteurs.forEach((e) => e());
      return final;
    }),
    connecter: jest.fn(),
    inscrire: jest.fn(),
    deconnecter: jest.fn(),
    requeteProtegee: jest.fn(),
  };
}

function Sonde() {
  const { etat, utilisateur } = useSession();
  return <Text>{`${etat}|${utilisateur?.nom ?? 'personne'}`}</Text>;
}

describe('SessionProvider', () => {
  it("restaure la session au montage puis expose connecté et l'utilisateur", async () => {
    const g = faux('connecte');
    render(
      <SessionProvider gestionnaire={g}>
        <Sonde />
      </SessionProvider>,
    );
    expect(g.restaurer).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('connecte|Client')).toBeTruthy());
  });

  it('expose chargement puis déconnecté', async () => {
    render(
      <SessionProvider gestionnaire={faux('deconnecte')}>
        <Sonde />
      </SessionProvider>,
    );
    expect(screen.getByText('chargement|personne')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('deconnecte|personne')).toBeTruthy());
  });

  it('useSession hors du provider lève une erreur', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Sonde />)).toThrow();
  });
});
