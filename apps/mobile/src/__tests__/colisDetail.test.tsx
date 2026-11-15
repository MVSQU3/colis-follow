import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { LIBELLES_STATUT, type ColisClientDto } from '@colis-follow/shared';

import ColisDetailEcran from '../ecrans/ColisDetailEcran';
import { Fournisseurs } from '../test/aide';
import { erreur, installerReseau, reponseAuth, restaurerReseau } from '../test/reseau';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: jest.fn() }),
}));

const CLE = 'colis-follow.jeton-renouvellement';

const colis = (statut: string, jours = 0): ColisClientDto =>
  ({
    id: 'c1',
    codeSuivi: '23456789AB',
    statut,
    mode: 'MARITIME',
    identifiantTransport: null,
    entrepriseTransitaire: 'Fret Express',
    datePrevueInitiale: '2026-11-01',
    datePrevueCourante: '2026-11-05',
    creeLe: '2026-10-01T10:00:00.000Z',
    livreLe: statut === 'LIVRE' ? '2026-11-06T10:00:00.000Z' : null,
    // Même un retard résiduel renvoyé par l'API ne doit pas s'afficher pour un colis livré.
    retard: { enRetard: jours > 0, joursRetard: jours, retardCumuleJours: jours },
  }) as unknown as ColisClientDto;

const HISTORIQUE = [
  { statut: 'RECU_EN_CHINE', date: '2026-10-01T10:00:00.000Z' },
  { statut: 'EXPEDIE', date: '2026-11-05T23:30:00.000Z' },
];
const REPORTS = [
  {
    ancienneDate: '2026-11-01',
    nouvelleDate: '2026-11-05',
    raison: 'Escale prolongée',
    date: '2026-10-20T08:00:00.000Z',
  },
];

beforeEach(async () => {
  await AsyncStorage.clear();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  mockBack.mockClear();
  (SecureStore as unknown as { __vider: () => void }).__vider();
  await SecureStore.setItemAsync(CLE, 'r0');
});
afterEach(() => {
  restaurerReseau();
  jest.useRealTimers();
});

const routes = (c: ColisClientDto, historique = HISTORIQUE, reports = REPORTS) => ({
  'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
  'GET /client/colis/c1': { corps: c },
  'GET /client/colis/c1/historique': { corps: historique },
  'GET /client/colis/c1/reports': { corps: reports },
});
const rendre = async () =>
  await render(
    <Fournisseurs>
      <ColisDetailEcran />
    </Fournisseurs>,
  );

describe('critère 2 : détail, historique, reports et retard cumulé', () => {
  it('affiche code, statut, transitaire, date prévue initiale et date prévue', async () => {
    installerReseau(routes(colis('EN_TRANSIT')));
    await rendre();
    expect(await screen.findByText('23456789AB')).toBeTruthy();
    expect(screen.getByText(LIBELLES_STATUT.EN_TRANSIT)).toBeTruthy();
    expect(screen.getByText('Fret Express')).toBeTruthy();
    expect(screen.getByText('Date prévue initiale')).toBeTruthy();
    expect(screen.getByText('01/11/2026')).toBeTruthy();
    expect(screen.getByText('Date prévue')).toBeTruthy();
    expect(screen.getByText('05/11/2026')).toBeTruthy();
  });

  it('colis en retard : badge « En retard de 4 jours » et « Retard cumulé » « 4 jours »', async () => {
    installerReseau(routes(colis('EN_TRANSIT', 4)));
    await rendre();
    expect(await screen.findByText('En retard de 4 jours')).toBeTruthy();
    expect(screen.getByText('Retard cumulé')).toBeTruthy();
    expect(screen.getByText('4 jours')).toBeTruthy();
  });

  it('colis à l’heure : « Retard cumulé » vaut « Aucun » et pas de badge', async () => {
    installerReseau(routes(colis('EN_TRANSIT', 0)));
    await rendre();
    expect(await screen.findByText('Retard cumulé')).toBeTruthy();
    expect(screen.getByText('Aucun')).toBeTruthy();
    expect(screen.queryByText(/En retard/)).toBeNull();
  });

  it('colis livré : ni badge de retard ni retard cumulé', async () => {
    installerReseau(routes(colis('LIVRE', 4)));
    await rendre();
    expect(await screen.findByText('23456789AB')).toBeTruthy();
    expect(screen.queryByText(/En retard/)).toBeNull();
    expect(screen.queryByText('Retard cumulé')).toBeNull();
  });

  it('historique : chaque statut avec son horodatage local', async () => {
    installerReseau(routes(colis('EXPEDIE')));
    await rendre();
    expect(await screen.findByText('Historique')).toBeTruthy();
    expect(screen.getByText(LIBELLES_STATUT.RECU_EN_CHINE)).toBeTruthy();
    expect(screen.getByText('01/10/2026 11:00')).toBeTruthy();
    expect(screen.getByText('06/11/2026 00:30')).toBeTruthy();
  });

  it('reports : ancienne → nouvelle date, raison et date du report', async () => {
    installerReseau(routes(colis('EN_TRANSIT', 4)));
    await rendre();
    expect(await screen.findByText('Reports')).toBeTruthy();
    expect(screen.getByText('01/11/2026 → 05/11/2026')).toBeTruthy();
    expect(screen.getByText('Escale prolongée')).toBeTruthy();
    expect(screen.getByText('20/10/2026 09:00')).toBeTruthy();
  });

  it('sans report : « Aucun report. »', async () => {
    installerReseau(routes(colis('EN_TRANSIT'), HISTORIQUE, []));
    await rendre();
    expect(await screen.findByText('Aucun report.')).toBeTruthy();
  });
});

describe('critère 3 : actualiser, chargement, erreur', () => {
  it('pendant le chargement, un indicateur est affiché', async () => {
    jest.useFakeTimers();
    installerReseau({
      'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
      'GET /client/colis/c1': 'suspendu',
      'GET /client/colis/c1/historique': 'suspendu',
      'GET /client/colis/c1/reports': 'suspendu',
    });
    await rendre();
    expect(await screen.findByTestId('detail-chargement')).toBeTruthy();
  });

  it('tirer pour actualiser relance les trois appels', async () => {
    const r = installerReseau(routes(colis('EN_TRANSIT')));
    await rendre();
    await screen.findByText('23456789AB');
    const { onRefresh } = screen.getByTestId('colis-detail').props.refreshControl.props;
    await onRefresh();
    await waitFor(() => expect(r.appels('GET /client/colis/c1')).toHaveLength(2));
    expect(r.appels('GET /client/colis/c1/historique')).toHaveLength(2);
    expect(r.appels('GET /client/colis/c1/reports')).toHaveLength(2);
  });

  it('erreur réseau : « Réessayer » recharge et affiche le colis', async () => {
    const ok = routes(colis('EN_TRANSIT'));
    installerReseau({
      ...ok,
      'GET /client/colis/c1': (_a, n) => (n === 1 ? 'reseau' : ok['GET /client/colis/c1']),
    });
    await rendre();
    await fireEvent.press(await screen.findByText('Réessayer'));
    expect(await screen.findByText('23456789AB')).toBeTruthy();
  });

  it('colis introuvable (404) : « Colis introuvable » et « Retour » revient en arrière', async () => {
    installerReseau({
      ...routes(colis('EN_TRANSIT')),
      'GET /client/colis/c1': erreur(404, 'Colis introuvable.'),
    });
    await rendre();
    expect(await screen.findByText('Colis introuvable')).toBeTruthy();
    await fireEvent.press(screen.getByText('Retour'));
    expect(mockBack).toHaveBeenCalled();
  });
});
