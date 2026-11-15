import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { LIBELLES_STATUT, type ColisClientDto } from '@colis-follow/shared';

import { MESSAGE_INJOIGNABLE } from '../api/erreurs';
import AccueilEcran from '../ecrans/AccueilEcran';
import { Fournisseurs } from '../test/aide';
import { erreur, installerReseau, reponseAuth, restaurerReseau } from '../test/reseau';

const CLE = 'colis-follow.jeton-renouvellement';
const GENERIQUE = 'Code invalide ou déjà utilisé.';

const colis = (codeSuivi: string, statut = 'EN_TRANSIT'): ColisClientDto =>
  ({
    id: `id-${codeSuivi}`,
    codeSuivi,
    statut,
    mode: 'MARITIME',
    identifiantTransport: null,
    entrepriseTransitaire: 'Fret Express',
    datePrevueInitiale: '2026-11-01',
    datePrevueCourante: '2026-11-05',
    livreLe: null,
    retard: { enRetard: false, joursRetard: 0, retardCumuleJours: 0 },
  }) as unknown as ColisClientDto;
const page = (elements: ColisClientDto[]) => ({
  corps: { elements, total: elements.length, page: 1, parPage: 20 },
});

beforeEach(async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  (SecureStore as unknown as { __vider: () => void }).__vider();
  await SecureStore.setItemAsync(CLE, 'r0');
});
afterEach(() => {
  restaurerReseau();
  jest.useRealTimers();
});

const base = (nombre: number, elements: ColisClientDto[] = []) => ({
  'POST /auth/renouvellement': reponseAuth('a1', 'r1'),
  'GET /client/colis/en-attente': { corps: { nombre } },
  'GET /client/colis?page=1': page(elements),
});
const rendre = async () =>
  await render(
    <Fournisseurs>
      <AccueilEcran />
    </Fournisseurs>,
  );
const saisir = async (code: string) => {
  await fireEvent.changeText(await screen.findByLabelText('Code de suivi'), code);
  await fireEvent.press(screen.getByText('Ajouter'));
};
const boutonDesactive = () =>
  screen.getByRole('button', { name: 'Ajouter' }).props.accessibilityState?.disabled === true;

describe('critère 1 : colis en attente', () => {
  it('affiche « 3 colis enregistrés avec votre numéro » et l’invitation au pluriel', async () => {
    installerReseau(base(3));
    await rendre();
    expect(await screen.findByText('3 colis enregistrés avec votre numéro')).toBeTruthy();
    expect(screen.getByText('Saisissez leur code de suivi pour les ajouter.')).toBeTruthy();
  });

  it('affiche le singulier pour 1 colis', async () => {
    installerReseau(base(1));
    await rendre();
    expect(await screen.findByText('1 colis enregistré avec votre numéro')).toBeTruthy();
    expect(screen.getByText('Saisissez son code de suivi pour l’ajouter.')).toBeTruthy();
  });

  it('sans colis en attente : ni compteur ni invitation, champ disponible', async () => {
    const r = installerReseau(base(0));
    await rendre();
    await waitFor(() => expect(r.appels('GET /client/colis/en-attente')).toHaveLength(1));
    expect(await screen.findByLabelText('Code de suivi')).toBeTruthy();
    expect(screen.queryByText(/enregistrés? avec votre numéro/)).toBeNull();
    expect(screen.queryByText(/code de suivi pour/)).toBeNull();
  });

  it('liste vide : « Aucun colis suivi »', async () => {
    installerReseau(base(0));
    await rendre();
    expect(await screen.findByText('Aucun colis suivi')).toBeTruthy();
  });

  it('affiche les colis déjà rattachés avec leur statut', async () => {
    installerReseau(base(0, [colis('23456789AB')]));
    await rendre();
    expect(await screen.findByText('23456789AB')).toBeTruthy();
    expect(screen.getByText(LIBELLES_STATUT.EN_TRANSIT)).toBeTruthy();
  });
});

describe('critère 2 : rattachement par code', () => {
  it('un code valide : envoie { code }, vide le champ, annonce, recharge et affiche le colis', async () => {
    let ajoute = false;
    const r = installerReseau({
      ...base(1),
      'GET /client/colis/en-attente': () => ({ corps: { nombre: ajoute ? 0 : 1 } }),
      'GET /client/colis?page=1': () => page(ajoute ? [colis('23456789AB')] : []),
      'POST /client/colis/rattachement': () => {
        ajoute = true;
        return { statut: 201, corps: colis('23456789AB') };
      },
    });
    await rendre();
    await saisir('23456789ab');
    await waitFor(() => expect(r.appels('POST /client/colis/rattachement')).toHaveLength(1));
    expect(r.appels('POST /client/colis/rattachement')[0]!.corps).toEqual({ code: '23456789ab' });
    expect(await screen.findByText('Colis 23456789AB ajouté.')).toBeTruthy();
    await waitFor(() => expect(r.appels('GET /client/colis?page=1')).toHaveLength(2));
    expect(r.appels('GET /client/colis/en-attente')).toHaveLength(2);
    expect(await screen.findByText(LIBELLES_STATUT.EN_TRANSIT)).toBeTruthy();
    expect(screen.getByLabelText('Code de suivi').props.value ?? '').toBe('');
  });

  it('code inconnu ou déjà pris : le message générique s’affiche sous le champ', async () => {
    installerReseau({ ...base(1), 'POST /client/colis/rattachement': erreur(404, GENERIQUE) });
    await rendre();
    await saisir('23456789AB');
    expect(await screen.findByText(GENERIQUE)).toBeTruthy();
  });

  it('erreur de champ (400) : le message du champ code s’affiche', async () => {
    installerReseau({
      ...base(1),
      'POST /client/colis/rattachement': erreur(400, 'Invalide', { code: 'Code mal formé.' }),
    });
    await rendre();
    await saisir('abc');
    expect(await screen.findByText('Code mal formé.')).toBeTruthy();
  });

  // Adapté pour #36 : seul l'échec détecté à l'envoi (expo-network indique encore « connecté »)
  // garde la saisie active ; quand expo-network signale « hors ligne », elle est désactivée
  // (voir horsLigne.test.tsx, critère 3).
  it('réseau coupé détecté seulement à l’envoi : message d’injoignabilité, saisie reste active', async () => {
    installerReseau({ ...base(1), 'POST /client/colis/rattachement': 'reseau' });
    await rendre();
    await saisir('23456789AB');
    expect(await screen.findByText(MESSAGE_INJOIGNABLE)).toBeTruthy();
    expect(screen.getByLabelText('Code de suivi').props.editable).not.toBe(false);
    expect(boutonDesactive()).toBe(false);
  });

  it('deux appuis pendant l’envoi n’envoient qu’une requête', async () => {
    // Requête suspendue : faux minuteurs, sinon le délai de 15 s d'appelerApi retient Jest.
    jest.useFakeTimers();
    const r = installerReseau({ ...base(1), 'POST /client/colis/rattachement': 'suspendu' });
    await rendre();
    await fireEvent.changeText(await screen.findByLabelText('Code de suivi'), '23456789AB');
    await fireEvent.press(screen.getByText('Ajouter'));
    await fireEvent.press(screen.getByText('Ajouter'));
    expect(r.appels('POST /client/colis/rattachement')).toHaveLength(1);
  });
});

describe('critère 3 : blocage (429)', () => {
  const MSG = 'Trop de tentatives de saisie de code. Réessayez dans 10 minutes.';

  it('affiche le message, désactive champ et bouton, puis les réactive après 600 s', async () => {
    jest.useFakeTimers();
    installerReseau({
      ...base(1),
      'POST /client/colis/rattachement': erreur(429, MSG, undefined, { 'Retry-After': '600' }),
    });
    await rendre();
    await saisir('23456789AB');
    expect(await screen.findByText(MSG)).toBeTruthy();
    expect(screen.getByLabelText('Code de suivi').props.editable).toBe(false);
    expect(boutonDesactive()).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(600_000);
    });
    expect(screen.getByLabelText('Code de suivi').props.editable).not.toBe(false);
    expect(boutonDesactive()).toBe(false);
    expect(screen.queryByText(MSG)).toBeNull();
  });

  it('sans Retry-After : désactivé 60 s par défaut', async () => {
    jest.useFakeTimers();
    installerReseau({ ...base(1), 'POST /client/colis/rattachement': erreur(429, MSG) });
    await rendre();
    await saisir('23456789AB');
    expect(await screen.findByText(MSG)).toBeTruthy();
    expect(boutonDesactive()).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(59_000);
    });
    expect(boutonDesactive()).toBe(true);
    await act(async () => {
      jest.advanceTimersByTime(2_000);
    });
    expect(boutonDesactive()).toBe(false);
  });
});
