import { render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { UTILISATEUR } from '../test/reseau';
import type { EtatSession, GestionnaireSession } from './gestionnaireSession';
import { SessionProvider } from './SessionProvider';
import { useSession } from './useSession';

function faux(final: EtatSession, liberer?: Promise<void>): GestionnaireSession {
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
      await liberer;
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
    await render(
      <SessionProvider gestionnaire={g}>
        <Sonde />
      </SessionProvider>,
    );
    expect(g.restaurer).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('connecte|Client')).toBeTruthy());
  });

  it('expose chargement puis déconnecté', async () => {
    let liberer!: () => void;
    const fin = new Promise<void>((ok) => (liberer = ok));
    await render(
      <SessionProvider gestionnaire={faux('deconnecte', fin)}>
        <Sonde />
      </SessionProvider>,
    );
    expect(screen.getByText('chargement|personne')).toBeTruthy();
    liberer();
    await waitFor(() => expect(screen.getByText('deconnecte|personne')).toBeTruthy());
  });

  it('useSession hors du provider lève une erreur', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<Sonde />)).rejects.toThrow();
  });
});
