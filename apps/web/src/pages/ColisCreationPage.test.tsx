import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { erreur, installerReseau, session } from '../test/reseau';

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'clipboard');
});

/**
 * Contrat : page `/colis/nouveau`, h1 « Nouveau colis ». Mode = radios « Aérien » / « Maritime »
 * (aucun choix par défaut n'est supposé : les tests cliquent toujours le mode voulu).
 * Date = <input type="date"> libellé « Date prévue ». Bouton « Créer le colis ».
 * Erreur de champ = description accessible du champ (helperText). Bandeau = role alert.
 */
const POST = 'POST /transitaire/colis';
const AUTH = { 'POST /auth/renouvellement': session() };
const MESSAGE_PASSEE = 'La date prévue ne peut pas être dans le passé.';

const jour = (decalage: number) =>
  new Date(Date.now() + decalage * 86_400_000).toISOString().slice(0, 10);
const demain = () => jour(2);
const hier = () => jour(-2);

const colis = (extra: Record<string, unknown> = {}) => ({
  id: 'c42',
  codeSuivi: 'ABC234XYZ9',
  nomClient: 'Awa Traoré',
  telephoneClient: '+2250700000000',
  mode: 'MARITIME',
  identifiantTransport: null,
  datePrevueInitiale: demain(),
  datePrevueCourante: demain(),
  statut: 'RECU_EN_CHINE',
  creeLe: '2026-11-01T10:00:00.000Z',
  livreLe: null,
  retard: { enRetard: false, joursRetard: 0, retardCumuleJours: 0 },
  ...extra,
});

async function ouvrir(routes: object = {}) {
  const r = installerReseau({ ...AUTH, ...routes } as Parameters<typeof installerReseau>[0]);
  const rendu = renderApp('/colis/nouveau');
  await screen.findByRole('heading', { level: 1, name: 'Nouveau colis' });
  return { ...r, ...rendu };
}

async function remplir(
  o: { nom?: string; tel?: string; mode?: string; id?: string; date?: string } = {},
) {
  await userEvent.type(screen.getByLabelText('Nom du client'), o.nom ?? 'Awa Traoré');
  await userEvent.type(screen.getByLabelText('Téléphone du client'), o.tel ?? '+2250700000000');
  await userEvent.click(screen.getByRole('radio', { name: o.mode ?? 'Maritime' }));
  if (o.id) await userEvent.type(screen.getByLabelText(/N° de vol|Navire/), o.id);
  fireEvent.change(screen.getByLabelText('Date prévue'), { target: { value: o.date ?? demain() } });
}
const envoyer = () => userEvent.click(screen.getByRole('button', { name: 'Créer le colis' }));

describe('Création : formulaire (critère 1)', () => {
  it('affiche les cinq champs', async () => {
    await ouvrir();
    expect(screen.getByLabelText('Nom du client')).toBeInTheDocument();
    expect(screen.getByLabelText('Téléphone du client')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Aérien' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Maritime' })).toBeInTheDocument();
    expect(screen.getByLabelText(/N° de vol|Navire/)).toBeInTheDocument();
    expect(screen.getByLabelText('Date prévue')).toHaveAttribute('type', 'date');
  });

  it('un envoi vide affiche les erreurs sous nom, téléphone et date, sans appel réseau', async () => {
    const r = await ouvrir();
    await envoyer();
    await waitFor(() =>
      expect(screen.getByLabelText('Nom du client')).toHaveAccessibleDescription(
        'Le nom du client est obligatoire.',
      ),
    );
    expect(screen.getByLabelText('Téléphone du client')).toHaveAccessibleDescription(
      'Le téléphone du client est obligatoire.',
    );
    expect(screen.getByLabelText('Date prévue')).toHaveAccessibleDescription(
      'La date prévue est obligatoire, au format AAAA-MM-JJ.',
    );
    expect(r.appels(POST)).toHaveLength(0);
  });

  it('un téléphone invalide affiche « Numéro de téléphone invalide. »', async () => {
    const r = await ouvrir();
    await remplir({ tel: '123' });
    await envoyer();
    await waitFor(() =>
      expect(screen.getByLabelText('Téléphone du client')).toHaveAccessibleDescription(
        'Numéro de téléphone invalide.',
      ),
    );
    expect(r.appels(POST)).toHaveLength(0);
  });

  it('une date passée affiche le message de date passée, sans appel réseau', async () => {
    const r = await ouvrir();
    await remplir({ date: hier() });
    await envoyer();
    await waitFor(() =>
      expect(screen.getByLabelText('Date prévue')).toHaveAccessibleDescription(MESSAGE_PASSEE),
    );
    expect(r.appels(POST)).toHaveLength(0);
  });

  it('le libellé de l’identifiant change avec le mode', async () => {
    await ouvrir();
    await userEvent.click(screen.getByRole('radio', { name: 'Aérien' }));
    expect(screen.getByLabelText('N° de vol')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Maritime' }));
    expect(screen.getByLabelText('Navire (MMSI ou nom)')).toBeInTheDocument();
  });

  it('un envoi valide sans identifiant transmet identifiantTransport: null', async () => {
    const r = await ouvrir({ [POST]: { statut: 201, corps: colis() } });
    await remplir({ mode: 'Aérien' });
    await envoyer();
    await waitFor(() => expect(r.appels(POST)).toHaveLength(1));
    expect(r.appels(POST)[0]!.corps).toEqual({
      nomClient: 'Awa Traoré',
      telephoneClient: '+2250700000000',
      mode: 'AERIEN',
      identifiantTransport: null,
      datePrevue: demain(),
    });
  });

  it('un identifiant renseigné est transmis', async () => {
    const r = await ouvrir({ [POST]: { statut: 201, corps: colis() } });
    await remplir({ mode: 'Maritime', id: '227349000' });
    await envoyer();
    await waitFor(() => expect(r.appels(POST)).toHaveLength(1));
    expect(r.appels(POST)[0]!.corps).toMatchObject({
      mode: 'MARITIME',
      identifiantTransport: '227349000',
    });
  });
});

describe('Création : code de suivi (critère 2)', () => {
  async function creer() {
    const r = await ouvrir({
      [POST]: { statut: 201, corps: colis() },
      'GET /transitaire/colis/c42': { statut: 200, corps: colis() },
      'GET /transitaire/colis/c42/historique': { statut: 200, corps: [] },
      'GET /transitaire/colis/c42/reports': { statut: 200, corps: [] },
    });
    await remplir();
    await envoyer();
    await screen.findByText('ABC234XYZ9');
    return r;
  }
  const stubClipboard = (writeText: () => Promise<void>) =>
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

  it('après un 201, « Colis créé » et le code de suivi s’affichent', async () => {
    await creer();
    expect(screen.getByText('Colis créé')).toBeInTheDocument();
    expect(screen.getByText('ABC234XYZ9')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nom du client')).not.toBeInTheDocument();
  });

  it('« Copier le code » copie le code et affiche « Code de suivi copié »', async () => {
    const writeText = vi.fn(async () => {});
    stubClipboard(writeText);
    await creer();
    await userEvent.click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(writeText).toHaveBeenCalledWith('ABC234XYZ9');
    expect(await screen.findByText('Code de suivi copié')).toBeInTheDocument();
  });

  it('si le presse-papiers échoue, affiche « Copie impossible »', async () => {
    stubClipboard(vi.fn(async () => Promise.reject(new Error('refusé'))));
    await creer();
    await userEvent.click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(await screen.findByText('Copie impossible : sélectionnez le code.')).toBeInTheDocument();
  });

  it('si le presse-papiers est indisponible, affiche « Copie impossible »', async () => {
    // happy-dom fournit navigator.clipboard : on le masque pour simuler un contexte non sécurisé.
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    await creer();
    await userEvent.click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(await screen.findByText('Copie impossible : sélectionnez le code.')).toBeInTheDocument();
  });

  it('« Voir le colis » mène à /colis/c42', async () => {
    const r = await creer();
    await userEvent.click(screen.getByText('Voir le colis'));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/colis/c42'));
  });

  it('« Créer un autre colis » réaffiche un formulaire vide', async () => {
    await creer();
    await userEvent.click(screen.getByRole('button', { name: 'Créer un autre colis' }));
    expect(await screen.findByLabelText('Nom du client')).toHaveValue('');
    expect(screen.getByLabelText('Téléphone du client')).toHaveValue('');
    expect(screen.getByLabelText('Date prévue')).toHaveValue('');
    expect(screen.queryByText('Colis créé')).not.toBeInTheDocument();
  });
});

describe('Création : erreurs de l’API (critère 3)', () => {
  it('une erreur sur datePrevue s’affiche sous la date', async () => {
    await ouvrir({ [POST]: erreur(400, 'Données invalides.', { datePrevue: 'Date refusée.' }) });
    await remplir();
    await envoyer();
    await waitFor(() =>
      expect(screen.getByLabelText('Date prévue')).toHaveAccessibleDescription('Date refusée.'),
    );
  });

  it('une erreur sur telephoneClient s’affiche sous le téléphone', async () => {
    await ouvrir({
      [POST]: erreur(400, 'Données invalides.', { telephoneClient: 'Téléphone refusé.' }),
    });
    await remplir();
    await envoyer();
    await waitFor(() =>
      expect(screen.getByLabelText('Téléphone du client')).toHaveAccessibleDescription(
        'Téléphone refusé.',
      ),
    );
    expect(screen.getByLabelText('Date prévue')).not.toHaveAccessibleDescription(
      'Téléphone refusé.',
    );
  });

  it.each([
    ['nomClient', 'Nom du client'],
    ['identifiantTransport', 'Navire (MMSI ou nom)'],
  ])('une erreur sur %s s’affiche sous le champ « %s »', async (champ, libelle) => {
    await ouvrir({ [POST]: erreur(400, 'Données invalides.', { [champ]: 'Valeur refusée.' }) });
    await remplir();
    await envoyer();
    await waitFor(() =>
      expect(screen.getByLabelText(libelle)).toHaveAccessibleDescription('Valeur refusée.'),
    );
  });

  it('une erreur sur mode s’affiche sous le choix du mode', async () => {
    await ouvrir({ [POST]: erreur(400, 'Données invalides.', { mode: 'Mode refusé.' }) });
    await remplir();
    await envoyer();
    await waitFor(() =>
      expect(screen.getByRole('radiogroup', { name: 'Mode' })).toHaveAccessibleDescription(
        'Mode refusé.',
      ),
    );
  });

  it('une erreur « _ » s’affiche dans le bandeau', async () => {
    await ouvrir({ [POST]: erreur(400, 'Données invalides.', { _: 'Requête incohérente.' }) });
    await remplir();
    await envoyer();
    expect(await screen.findByRole('alert')).toHaveTextContent('Requête incohérente.');
  });

  it('une erreur réseau s’affiche dans le bandeau', async () => {
    await ouvrir({ [POST]: 'reseau' });
    await remplir();
    await envoyer();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('un 401 dont le renouvellement échoue renvoie vers /connexion', async () => {
    const { router } = await ouvrir({
      'POST /auth/renouvellement': (_a: unknown, n: number) =>
        n === 1 ? session() : erreur(401, 'Session expirée ou invalide. Reconnectez-vous.'),
      [POST]: erreur(401, 'Non authentifié.'),
    });
    await remplir();
    await envoyer();
    await waitFor(() => expect(router.state.location.pathname).toBe('/connexion'));
  });
});
