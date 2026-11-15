import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { LIBELLES_STATUT, type ColisClientDto } from '@colis-follow/shared';

import AccueilEcran from '../ecrans/AccueilEcran';
import ColisDetailEcran from '../ecrans/ColisDetailEcran';
import { clesDuCache, HEURE_AFFICHEE, lireBrut, semerDetail, semerListe } from '../test/cache';
import { Fournisseurs } from '../test/aide';
import { definirReseau, HORS_LIGNE, reinitialiserReseau } from '../test/etatReseau';
import { erreur, installerReseau, reponseAuth, restaurerReseau } from '../test/reseau';

jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useLocalSearchParams: () => ({ id: 'c1' }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
}));

const CLE = 'colis-follow.jeton-renouvellement';
const CLE_LISTE = 'colis-follow.cache.u2.liste';
const CLE_DETAIL = 'colis-follow.cache.u2.colis.c1';

const colis = (codeSuivi: string, id = `id-${codeSuivi}`): ColisClientDto =>
  ({
    id,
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
  }) as unknown as ColisClientDto;
const page = (elements: ColisClientDto[], total = elements.length, p = 1) => ({
  corps: { elements, total, page: p, parPage: 20 },
});

const HISTORIQUE = [{ statut: 'RECU_EN_CHINE', date: '2026-10-01T10:00:00.000Z' }];
const REPORTS = [
  {
    ancienneDate: '2026-11-01',
    nouvelleDate: '2026-11-05',
    raison: 'Escale prolongée',
    date: '2026-10-20T08:00:00.000Z',
  },
];
const DONNEES_DETAIL = {
  colis: colis('23456789AB', 'c1'),
  historique: HISTORIQUE,
  reports: REPORTS,
};

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  reinitialiserReseau();
  await AsyncStorage.clear();
  (SecureStore as unknown as { __vider: () => void }).__vider();
  await SecureStore.setItemAsync(CLE, 'r0');
});
afterEach(() => {
  restaurerReseau();
  jest.useRealTimers();
});

const baseAccueil = {
  'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
  'GET /client/colis/en-attente': { corps: { nombre: 0 } },
};
const rendreAccueil = async () =>
  await render(
    <Fournisseurs>
      <AccueilEcran />
    </Fournisseurs>,
  );
const baseDetail = {
  'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
  'GET /client/colis/c1': { corps: DONNEES_DETAIL.colis },
  'GET /client/colis/c1/historique': { corps: HISTORIQUE },
  'GET /client/colis/c1/reports': { corps: REPORTS },
};
const rendreDetail = async () =>
  await render(
    <Fournisseurs>
      <ColisDetailEcran />
    </Fournisseurs>,
  );
const bandeau = () => screen.getByTestId('bandeau-hors-ligne');

describe('critère 1 : la liste est mise en cache après chaque réponse réussie', () => {
  it('la première page chargée est enregistrée pour le compte connecté, avec son total', async () => {
    installerReseau({
      ...baseAccueil,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')], 3),
    });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    await waitFor(async () => expect(await lireBrut(CLE_LISTE)).not.toBeNull());
    const cache = await lireBrut(CLE_LISTE);
    expect(cache!.donnees.elements.map((c: ColisClientDto) => c.codeSuivi)).toEqual(['AAAAAAAA22']);
    expect(cache!.donnees.total).toBe(3);
    expect(new Date(cache!.enregistreLe).toISOString()).toBe(cache!.enregistreLe);
  });

  it('après « Voir plus », le cache contient la liste cumulée des deux pages', async () => {
    installerReseau({
      ...baseAccueil,
      'GET /client/colis?page=1': page([colis('AAAAAAAA22')], 2),
      'GET /client/colis?page=2': page([colis('BBBBBBBB33')], 2, 2),
    });
    await rendreAccueil();
    await fireEvent.press(await screen.findByText('Voir plus'));
    await screen.findByText('BBBBBBBB33');
    await waitFor(async () =>
      expect(
        (await lireBrut(CLE_LISTE))!.donnees.elements.map((c: ColisClientDto) => c.codeSuivi),
      ).toEqual(['AAAAAAAA22', 'BBBBBBBB33']),
    );
    expect((await lireBrut(CLE_LISTE))!.donnees.total).toBe(2);
  });

  it('une réponse en erreur (500) n’écrase pas le cache existant', async () => {
    await semerListe('u2', [colis('AAAAAAAA22')]);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': erreur(500, 'Erreur') });
    await rendreAccueil();
    await screen.findByText('Réessayer');
    expect((await lireBrut(CLE_LISTE))!.donnees.elements).toHaveLength(1);
  });
});

describe('critère 1 : sans réseau, la liste vient du cache avec l’heure de mise à jour', () => {
  it('requête injoignable avec un cache : les colis du cache et le bandeau s’affichent', async () => {
    await semerListe('u2', [colis('AAAAAAAA22'), colis('BBBBBBBB33')]);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    expect(await screen.findByText('AAAAAAAA22')).toBeTruthy();
    expect(screen.getByText('BBBBBBBB33')).toBeTruthy();
    expect(screen.getAllByText(LIBELLES_STATUT.EN_TRANSIT)).toHaveLength(2);
    expect(bandeau()).toBeTruthy();
    expect(screen.queryByText('Réessayer')).toBeNull();
  });

  it('le bandeau indique la dernière mise à jour du cache', async () => {
    await semerListe('u2', [colis('AAAAAAAA22')]);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    expect(bandeau()).toHaveTextContent(`Dernière mise à jour le ${HEURE_AFFICHEE}`, {
      exact: false,
    });
  });

  it('expo-network hors ligne avec un cache : colis du cache et bandeau', async () => {
    await semerListe('u2', [colis('AAAAAAAA22')]);
    await definirReseau(HORS_LIGNE);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    expect(await screen.findByText('AAAAAAAA22')).toBeTruthy();
    expect(bandeau()).toHaveTextContent(`Dernière mise à jour le ${HEURE_AFFICHEE}`, {
      exact: false,
    });
  });

  it('hors ligne, « Voir plus » n’est pas proposé même si le total dépasse la liste en cache', async () => {
    await semerListe('u2', [colis('AAAAAAAA22')], 2);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    expect(screen.queryByText('Voir plus')).toBeNull();
  });

  it('sans cache : le message d’erreur et « Réessayer » restent affichés', async () => {
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    expect(await screen.findByText('Réessayer')).toBeTruthy();
  });

  it('le cache d’un autre compte n’est jamais affiché', async () => {
    await semerListe('autre-compte', [colis('AAAAAAAA22')]);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    expect(await screen.findByText('Réessayer')).toBeTruthy();
    expect(screen.queryByText('AAAAAAAA22')).toBeNull();
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull();
  });
});

describe('critère 2 : le bandeau signale des données peut-être périmées', () => {
  it('le bandeau « Hors connexion » avertit que les données peuvent être périmées', async () => {
    await semerListe('u2', [colis('AAAAAAAA22')]);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': 'reseau' });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    expect(bandeau()).toHaveTextContent('Hors connexion', { exact: false });
    expect(bandeau()).toHaveTextContent('Données peut-être périmées', { exact: false });
  });

  it('en ligne, aucun bandeau n’est affiché', async () => {
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([colis('AAAAAAAA22')]) });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull();
  });

  it('le bandeau apparaît quand le téléphone perd le réseau, puis disparaît au retour', async () => {
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([colis('AAAAAAAA22')]) });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    await definirReseau(HORS_LIGNE);
    expect(bandeau()).toHaveTextContent('Données peut-être périmées', { exact: false });
    expect(screen.queryByText('Voir plus')).toBeNull();
    await definirReseau({ isConnected: true, isInternetReachable: true });
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull();
  });

  it('une connexion sans accès à Internet (isInternetReachable faux) déclenche aussi le bandeau', async () => {
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([colis('AAAAAAAA22')]) });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    await definirReseau({ isConnected: true, isInternetReachable: false });
    expect(bandeau()).toBeTruthy();
  });
});

describe('critère 3 : aucune écriture hors connexion', () => {
  const rattachement = 'POST /client/colis/rattachement';

  it('hors ligne : la saisie du code est désactivée, ainsi que « Ajouter »', async () => {
    await definirReseau(HORS_LIGNE);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([]) });
    await rendreAccueil();
    expect((await screen.findByLabelText('Code de suivi')).props.editable).toBe(false);
    expect(screen.getByRole('button', { name: 'Ajouter' }).props.accessibilityState?.disabled).toBe(
      true,
    );
  });

  it('hors ligne : « Connexion requise pour ajouter un colis » est affiché', async () => {
    await definirReseau(HORS_LIGNE);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([]) });
    await rendreAccueil();
    expect(await screen.findByText('Connexion requise pour ajouter un colis')).toBeTruthy();
  });

  it('hors ligne : aucune demande de rattachement n’est envoyée', async () => {
    await definirReseau(HORS_LIGNE);
    const r = installerReseau({
      ...baseAccueil,
      'GET /client/colis?page=1': page([]),
      [rattachement]: { statut: 201, corps: colis('23456789AB') },
    });
    await rendreAccueil();
    await fireEvent.changeText(await screen.findByLabelText('Code de suivi'), '23456789AB');
    await fireEvent.press(screen.getByText('Ajouter'));
    expect(r.appels(rattachement)).toHaveLength(0);
  });

  it('en ligne : saisie active et aucune mention de connexion requise', async () => {
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([]) });
    await rendreAccueil();
    expect((await screen.findByLabelText('Code de suivi')).props.editable).not.toBe(false);
    expect(screen.queryByText('Connexion requise pour ajouter un colis')).toBeNull();
  });

  it('au retour du réseau, la saisie est de nouveau possible', async () => {
    await definirReseau(HORS_LIGNE);
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([]) });
    await rendreAccueil();
    await screen.findByText('Connexion requise pour ajouter un colis');
    await definirReseau({ isConnected: true, isInternetReachable: true });
    expect(screen.getByLabelText('Code de suivi').props.editable).not.toBe(false);
    expect(screen.queryByText('Connexion requise pour ajouter un colis')).toBeNull();
  });
});

describe('critère 1 : le détail est mis en cache après une réponse réussie', () => {
  it('colis, historique et reports sont enregistrés pour le compte connecté', async () => {
    installerReseau(baseDetail);
    await rendreDetail();
    await screen.findByText('23456789AB');
    await waitFor(async () => expect(await lireBrut(CLE_DETAIL)).not.toBeNull());
    const cache = await lireBrut(CLE_DETAIL);
    expect(cache!.donnees.colis.codeSuivi).toBe('23456789AB');
    expect(cache!.donnees.historique).toEqual(HISTORIQUE);
    expect(cache!.donnees.reports).toEqual(REPORTS);
  });

  it('si l’un des trois appels échoue, rien n’est enregistré', async () => {
    installerReseau({ ...baseDetail, 'GET /client/colis/c1/reports': erreur(500, 'Erreur') });
    await rendreDetail();
    await screen.findByText('Réessayer');
    expect(await lireBrut(CLE_DETAIL)).toBeNull();
  });
});

describe('critère 1 : sans réseau, le détail vient du cache avec l’heure de mise à jour', () => {
  const coupe = {
    ...baseDetail,
    'GET /client/colis/c1': 'reseau' as const,
    'GET /client/colis/c1/historique': 'reseau' as const,
    'GET /client/colis/c1/reports': 'reseau' as const,
  };

  it('requête injoignable avec un cache : détail, historique, reports et bandeau', async () => {
    await semerDetail('u2', 'c1', DONNEES_DETAIL);
    installerReseau(coupe);
    await rendreDetail();
    expect(await screen.findByText('23456789AB')).toBeTruthy();
    expect(screen.getByText('Fret Express')).toBeTruthy();
    expect(screen.getByText('01/10/2026 11:00')).toBeTruthy();
    expect(screen.getByText('Escale prolongée')).toBeTruthy();
    expect(bandeau()).toHaveTextContent(`Dernière mise à jour le ${HEURE_AFFICHEE}`, {
      exact: false,
    });
    expect(bandeau()).toHaveTextContent('Données peut-être périmées', { exact: false });
    expect(screen.queryByText('Réessayer')).toBeNull();
  });

  it('expo-network hors ligne avec un cache : détail du cache et bandeau', async () => {
    await semerDetail('u2', 'c1', DONNEES_DETAIL);
    await definirReseau(HORS_LIGNE);
    installerReseau(coupe);
    await rendreDetail();
    expect(await screen.findByText('23456789AB')).toBeTruthy();
    expect(bandeau()).toHaveTextContent('Hors connexion', { exact: false });
  });

  it('sans cache : « Ce colis n’est pas disponible hors connexion »', async () => {
    installerReseau(coupe);
    await rendreDetail();
    expect(await screen.findByText('Ce colis n’est pas disponible hors connexion')).toBeTruthy();
  });

  it('le cache d’un autre colis n’est pas utilisé', async () => {
    await semerDetail('u2', 'c2', DONNEES_DETAIL);
    installerReseau(coupe);
    await rendreDetail();
    expect(await screen.findByText('Ce colis n’est pas disponible hors connexion')).toBeTruthy();
    expect(screen.queryByText('23456789AB')).toBeNull();
  });

  it('le cache d’un autre compte n’est jamais affiché', async () => {
    await semerDetail('autre-compte', 'c1', DONNEES_DETAIL);
    installerReseau(coupe);
    await rendreDetail();
    expect(await screen.findByText('Ce colis n’est pas disponible hors connexion')).toBeTruthy();
    expect(screen.queryByText('23456789AB')).toBeNull();
  });

  it('un colis introuvable (404) reste « Colis introuvable », même avec un cache', async () => {
    await semerDetail('u2', 'c1', DONNEES_DETAIL);
    installerReseau({ ...baseDetail, 'GET /client/colis/c1': erreur(404, 'Colis introuvable.') });
    await rendreDetail();
    expect(await screen.findByText('Colis introuvable')).toBeTruthy();
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull();
  });

  it('en ligne, aucun bandeau n’est affiché sur le détail', async () => {
    installerReseau(baseDetail);
    await rendreDetail();
    await screen.findByText('23456789AB');
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull();
  });
});

describe('critère 4 : un cache écrit n’est jamais mélangé entre comptes', () => {
  it('seul le cache du compte connecté est écrit (clés préfixées par son identifiant)', async () => {
    installerReseau({ ...baseAccueil, 'GET /client/colis?page=1': page([colis('AAAAAAAA22')]) });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    await waitFor(async () => expect((await clesDuCache()).length).toBeGreaterThan(0));
    expect((await clesDuCache()).every((cle) => cle.startsWith('colis-follow.cache.u2.'))).toBe(
      true,
    );
  });

  it('une liste reçue après « Se déconnecter » n’est pas remise en cache', async () => {
    let livrerListe: () => void = () => undefined;
    const actualisation = { retenue: false };
    installerReseau({
      ...baseAccueil,
      // Chargement initial immédiat ; l'actualisation ne répond qu'après la déconnexion.
      'GET /client/colis?page=1': () => {
        if (!actualisation.retenue) return page([colis('AAAAAAAA22')]);
        return new Promise((ok) => {
          livrerListe = () => ok(page([colis('AAAAAAAA22')]));
        });
      },
      'POST /auth/deconnexion': { statut: 204 },
    });
    await rendreAccueil();
    await screen.findByText('AAAAAAAA22');
    await waitFor(async () => expect((await clesDuCache()).length).toBeGreaterThan(0));
    actualisation.retenue = true;
    const { onRefresh } = screen.getByTestId('accueil').props.refreshControl.props;
    void onRefresh();
    await fireEvent.press(screen.getByText('Se déconnecter'));
    await waitFor(async () => expect(await clesDuCache()).toEqual([]));
    livrerListe();
    // Laisse passer une éventuelle écriture tardive avant de conclure.
    await new Promise((fin) => setTimeout(fin, 50));
    expect(await clesDuCache()).toEqual([]);
  });
});
