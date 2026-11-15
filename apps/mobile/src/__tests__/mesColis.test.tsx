import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { LIBELLES_STATUT, type ColisClientDto } from '@colis-follow/shared';

import AccueilEcran from '../ecrans/AccueilEcran';
import { Fournisseurs } from '../test/aide';
import { installerReseau, reponseAuth, restaurerReseau } from '../test/reseau';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
}));

const CLE = 'colis-follow.jeton-renouvellement';

const colis = (
  codeSuivi: string,
  extra: { statut?: string; courante?: string; joursRetard?: number } = {},
): ColisClientDto =>
  ({
    id: `id-${codeSuivi}`,
    codeSuivi,
    statut: extra.statut ?? 'EN_TRANSIT',
    mode: 'MARITIME',
    identifiantTransport: null,
    entrepriseTransitaire: 'Fret Express',
    datePrevueInitiale: '2026-11-01',
    datePrevueCourante: extra.courante ?? '2026-11-05',
    creeLe: '2026-10-01T10:00:00.000Z',
    livreLe: null,
    retard: {
      enRetard: (extra.joursRetard ?? 0) > 0,
      joursRetard: extra.joursRetard ?? 0,
      retardCumuleJours: extra.joursRetard ?? 0,
    },
  }) as unknown as ColisClientDto;
const page = (elements: ColisClientDto[], total = elements.length, p = 1) => ({
  corps: { elements, total, page: p, parPage: 20 },
});

beforeEach(async () => {
  await AsyncStorage.clear();
  mockPush.mockClear();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  (SecureStore as unknown as { __vider: () => void }).__vider();
  await SecureStore.setItemAsync(CLE, 'r0');
});
afterEach(() => {
  restaurerReseau();
  jest.useRealTimers();
});

const base = {
  'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
  'GET /client/colis/en-attente': { corps: { nombre: 0 } },
};
const rendre = async () =>
  await render(
    <Fournisseurs>
      <AccueilEcran />
    </Fournisseurs>,
  );

describe('critère 1 : la liste montre code, statut, date prévue et retard', () => {
  it('chaque ligne affiche le code, le statut et « Prévu le JJ/MM/AAAA »', async () => {
    installerReseau({ ...base, 'GET /client/colis?page=1': page([colis('23456789AB')]) });
    await rendre();
    expect(await screen.findByText('23456789AB')).toBeTruthy();
    expect(screen.getByText(LIBELLES_STATUT.EN_TRANSIT)).toBeTruthy();
    expect(screen.getByText('Prévu le 05/11/2026')).toBeTruthy();
  });

  it('un colis en retard affiche « En retard de 3 jours »', async () => {
    installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('23456789AB', { joursRetard: 3 })]),
    });
    await rendre();
    expect(await screen.findByText('En retard de 3 jours')).toBeTruthy();
  });

  it('un colis à l’heure n’affiche aucun badge de retard', async () => {
    installerReseau({ ...base, 'GET /client/colis?page=1': page([colis('23456789AB')]) });
    await rendre();
    await screen.findByText('23456789AB');
    expect(screen.queryByText(/En retard/)).toBeNull();
  });

  it('seul le colis en retard porte le badge quand la liste en contient deux', async () => {
    installerReseau({
      ...base,
      'GET /client/colis?page=1': page([
        colis('AAAAAAAA22', { joursRetard: 1 }),
        colis('BBBBBBBB33'),
      ]),
    });
    await rendre();
    expect(await screen.findByText('En retard de 1 jour')).toBeTruthy();
    expect(screen.getAllByText(/En retard/)).toHaveLength(1);
  });

  it('toucher une ligne ouvre le détail /colis/<id>', async () => {
    installerReseau({ ...base, 'GET /client/colis?page=1': page([colis('23456789AB')]) });
    await rendre();
    await screen.findByText('23456789AB');
    await fireEvent.press(screen.getByRole('button', { name: /23456789AB/ }));
    expect(mockPush).toHaveBeenCalledWith('/colis/id-23456789AB');
  });

  it('« Voir plus » charge la page 2 et ajoute les colis à la suite', async () => {
    const r = installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')], 2),
      'GET /client/colis?page=2': page([colis('BBBBBBBB33')], 2, 2),
    });
    await rendre();
    await fireEvent.press(await screen.findByText('Voir plus'));
    expect(await screen.findByText('BBBBBBBB33')).toBeTruthy();
    expect(screen.getByText('AAAAAAAA22')).toBeTruthy();
    expect(r.appels('GET /client/colis?page=2')).toHaveLength(1);
    expect(screen.queryByText('Voir plus')).toBeNull();
  });

  it('pas de « Voir plus » quand tous les colis sont chargés', async () => {
    installerReseau({ ...base, 'GET /client/colis?page=1': page([colis('AAAAAAAA22')]) });
    await rendre();
    await screen.findByText('AAAAAAAA22');
    expect(screen.queryByText('Voir plus')).toBeNull();
  });
});

describe('critère 3 : actualiser, chargement, erreur, liste vide', () => {
  it('tirer pour actualiser relance les colis en attente et la première page', async () => {
    const r = installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')]),
    });
    await rendre();
    await screen.findByText('AAAAAAAA22');
    const { onRefresh } = screen.getByTestId('accueil').props.refreshControl.props;
    await onRefresh();
    await waitFor(() => expect(r.appels('GET /client/colis?page=1')).toHaveLength(2));
    expect(r.appels('GET /client/colis/en-attente')).toHaveLength(2);
  });

  it('pendant le chargement, un squelette est affiché', async () => {
    jest.useFakeTimers();
    installerReseau({ ...base, 'GET /client/colis?page=1': 'suspendu' });
    await rendre();
    expect(await screen.findByTestId('colis-chargement')).toBeTruthy();
  });

  it('en cas d’erreur : message et « Réessayer » qui recharge la liste', async () => {
    const r = installerReseau({
      ...base,
      'GET /client/colis?page=1': (_a, n) => (n === 1 ? 'reseau' : page([colis('AAAAAAAA22')])),
    });
    await rendre();
    await fireEvent.press(await screen.findByText('Réessayer'));
    expect(await screen.findByText('AAAAAAAA22')).toBeTruthy();
    expect(r.appels('GET /client/colis?page=1')).toHaveLength(2);
  });

  it('liste vide : « Aucun colis suivi » et l’invitation à saisir un code', async () => {
    installerReseau({ ...base, 'GET /client/colis?page=1': page([]) });
    await rendre();
    expect(await screen.findByText('Aucun colis suivi')).toBeTruthy();
    expect(
      screen.getByText(
        'Saisissez le code de suivi reçu de votre transitaire pour ajouter un colis.',
      ),
    ).toBeTruthy();
  });
});

describe('critère 1 : un colis livré n’affiche plus de retard dans la liste', () => {
  it('même si l’API signale un retard résiduel, aucun badge pour un colis LIVRE', async () => {
    installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('23456789AB', { statut: 'LIVRE', joursRetard: 4 })]),
    });
    await rendre();
    expect(await screen.findByText(LIBELLES_STATUT.LIVRE)).toBeTruthy();
    expect(screen.queryByText(/En retard/)).toBeNull();
  });
});

describe('pagination « Voir plus » : doublons, erreur et actualisation', () => {
  it('un colis déjà affiché revenu en page 2 n’apparaît qu’une fois', async () => {
    installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')], 2),
      'GET /client/colis?page=2': page([colis('AAAAAAAA22'), colis('BBBBBBBB33')], 2, 2),
    });
    await rendre();
    await fireEvent.press(await screen.findByText('Voir plus'));
    expect(await screen.findByText('BBBBBBBB33')).toBeTruthy();
    expect(screen.getAllByText('AAAAAAAA22')).toHaveLength(1);
  });

  it('échec de la page 2 : « Réessayer » recharge la première page', async () => {
    const r = installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')], 2),
      'GET /client/colis?page=2': 'reseau',
    });
    await rendre();
    await fireEvent.press(await screen.findByText('Voir plus'));
    await fireEvent.press(await screen.findByText('Réessayer'));
    expect(await screen.findByText('AAAAAAAA22')).toBeTruthy();
    expect(r.appels('GET /client/colis?page=1')).toHaveLength(2);
  });

  it('une page 2 arrivée après une actualisation est ignorée', async () => {
    let livrerPage2: () => void = () => undefined;
    installerReseau({
      ...base,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')], 2),
      'GET /client/colis?page=2': () =>
        new Promise((ok) => {
          livrerPage2 = () => ok(page([colis('BBBBBBBB33')], 2, 2));
        }),
    });
    await rendre();
    await fireEvent.press(await screen.findByText('Voir plus'));
    const { onRefresh } = screen.getByTestId('accueil').props.refreshControl.props;
    await onRefresh();
    await waitFor(() => expect(screen.getByText('AAAAAAAA22')).toBeTruthy());
    livrerPage2();
    await waitFor(() => expect(screen.getByText('Voir plus')).toBeTruthy());
    expect(screen.queryByText('BBBBBBBB33')).toBeNull();
  });
});
