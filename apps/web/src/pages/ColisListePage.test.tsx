import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { erreur, installerReseau, session } from '../test/reseau';

afterEach(() => vi.unstubAllGlobals());

/**
 * Contrat de requête : l'URL est construite avec URLSearchParams dans l'ordre
 * statut, mode, q, page, parPage ; les filtres vides sont omis.
 * Contrat de rendu : ligne en retard = `data-retard="true"` ; chargement = élément `[aria-busy="true"]`.
 */
const LISTE = 'GET /transitaire/colis?page=1&parPage=20';

const retard0 = { enRetard: false, joursRetard: 0, retardCumuleJours: 0 };
const colis = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  codeSuivi: `CODE${id}`,
  nomClient: `Client ${id}`,
  telephoneClient: '+2250700000000',
  mode: 'MARITIME',
  identifiantTransport: null,
  datePrevueInitiale: '2026-12-01',
  datePrevueCourante: '2026-12-01',
  statut: 'EXPEDIE',
  creeLe: '2026-11-01T10:00:00.000Z',
  livreLe: null,
  retard: retard0,
  ...extra,
});
const page = (elements: unknown[], total = elements.length, numero = 1) => ({
  statut: 200,
  corps: { elements, total, page: numero, parPage: 20 },
});
const AUTH = { 'POST /auth/renouvellement': session() };

describe('Liste des colis', () => {
  it('affiche les colis avec code, client, mode, statut et date prévue', async () => {
    installerReseau({
      ...AUTH,
      [LISTE]: page([
        colis('a1', { mode: 'AERIEN', statut: 'EN_TRANSIT', datePrevueCourante: '2026-12-05' }),
      ]),
    });
    renderApp('/colis');
    expect(await screen.findByRole('heading', { level: 1, name: 'Colis' })).toBeInTheDocument();
    const ligne = (await screen.findByText('CODEa1')).closest('tr')!;
    expect(within(ligne).getByText('Client a1')).toBeInTheDocument();
    expect(within(ligne).getByText('Aérien')).toBeInTheDocument();
    expect(within(ligne).getByText('En transit')).toBeInTheDocument();
    expect(within(ligne).getByText(/2026|05\/12/)).toBeInTheDocument();
  });

  it('met en évidence un colis en retard et pas les autres', async () => {
    installerReseau({
      ...AUTH,
      [LISTE]: page([
        colis('late', { retard: { enRetard: true, joursRetard: 3, retardCumuleJours: 3 } }),
        colis('ok'),
      ]),
    });
    renderApp('/colis');
    const tardive = (await screen.findByText('CODElate')).closest('tr')!;
    expect(tardive).toHaveAttribute('data-retard', 'true');
    expect(within(tardive).getByText('En retard de 3 j')).toBeInTheDocument();
    const normale = screen.getByText('CODEok').closest('tr')!;
    expect(normale).not.toHaveAttribute('data-retard', 'true');
    expect(screen.getAllByText(/En retard de/)).toHaveLength(1);
  });

  it('filtre par statut et par mode en revenant à la page 1', async () => {
    const r = installerReseau({
      ...AUTH,
      [LISTE]: page([colis('a1')]),
      'GET /transitaire/colis?statut=EN_TRANSIT&page=1&parPage=20': page([colis('b2')]),
      'GET /transitaire/colis?statut=EN_TRANSIT&mode=AERIEN&page=1&parPage=20': page([colis('c3')]),
    });
    renderApp('/colis');
    await screen.findByText('CODEa1');
    await userEvent.selectOptions(screen.getByLabelText('Statut'), 'En transit');
    expect(await screen.findByText('CODEb2')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Mode'), 'Aérien');
    expect(await screen.findByText('CODEc3')).toBeInTheDocument();
    expect(
      r.appels('GET /transitaire/colis?statut=EN_TRANSIT&mode=AERIEN&page=1&parPage=20'),
    ).toHaveLength(1);
  });

  it('propose Tous plus tous les statuts et les deux modes', async () => {
    installerReseau({ ...AUTH, [LISTE]: page([colis('a1')]) });
    renderApp('/colis');
    await screen.findByText('CODEa1');
    const statuts = within(screen.getByLabelText('Statut')).getAllByRole('option');
    expect(statuts.map((o) => o.textContent)).toEqual([
      'Tous',
      'Reçu en Chine',
      'Expédié',
      'En transit',
      'Arrivé au port/aéroport',
      'Dédouané',
      'Prêt à retirer',
      'Livré',
    ]);
    const modes = within(screen.getByLabelText('Mode')).getAllByRole('option');
    expect(modes.map((o) => o.textContent)).toEqual(['Tous', 'Aérien', 'Maritime']);
  });

  it('recherche après un court délai (anti-rebond) avec le paramètre q', async () => {
    const r = installerReseau({
      ...AUTH,
      [LISTE]: page([colis('a1')]),
      'GET /transitaire/colis?q=awa&page=1&parPage=20': page([colis('s1')]),
    });
    renderApp('/colis');
    await screen.findByText('CODEa1');
    await userEvent.type(screen.getByLabelText('Rechercher'), 'awa');
    expect(await screen.findByText('CODEs1', {}, { timeout: 3000 })).toBeInTheDocument();
    // une seule requête de recherche malgré trois frappes
    expect(r.journal.filter((a) => a.chemin.includes('q='))).toHaveLength(1);
  });

  it('resynchronise le champ de recherche quand l’URL change (Précédent)', async () => {
    const r = installerReseau({
      ...AUTH,
      [LISTE]: page([colis('a1')]),
      'GET /transitaire/colis?q=abc&page=1&parPage=20': page([colis('s1')]),
    });
    const { router } = renderApp('/colis?q=abc');
    await screen.findByText('CODEs1');
    expect(screen.getByLabelText('Rechercher')).toHaveValue('abc');
    await router.navigate('/colis');
    await screen.findByText('CODEa1');
    expect(screen.getByLabelText('Rechercher')).toHaveValue('');
    await new Promise((res) => setTimeout(res, 500));
    expect(r.appels('GET /transitaire/colis?q=abc&page=1&parPage=20')).toHaveLength(1);
    expect(router.state.location.search).toBe('');
  });

  it('ouvre le détail au clic sur une ligne', async () => {
    installerReseau({
      ...AUTH,
      [LISTE]: page([colis('a1')]),
      'GET /transitaire/colis/a1': { statut: 200, corps: colis('a1') },
      'GET /transitaire/colis/a1/historique': { statut: 200, corps: [] },
      'GET /transitaire/colis/a1/reports': { statut: 200, corps: [] },
    });
    const { router } = renderApp('/colis');
    await userEvent.click(await screen.findByText('CODEa1'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/colis/a1'));
  });

  it('le bouton « Nouveau colis » mène à /colis/nouveau', async () => {
    installerReseau({ ...AUTH, [LISTE]: page([colis('a1')]) });
    const { router } = renderApp('/colis');
    await userEvent.click(await screen.findByText('Nouveau colis')); // lien ou bouton
    await waitFor(() => expect(router.state.location.pathname).toBe('/colis/nouveau'));
  });

  it('pagine : la page suivante demande page=2', async () => {
    const r = installerReseau({
      ...AUTH,
      [LISTE]: page([colis('a1')], 45),
      'GET /transitaire/colis?page=2&parPage=20': page([colis('p2')], 45, 2),
    });
    renderApp('/colis');
    await screen.findByText('CODEa1');
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }));
    expect(await screen.findByText('CODEp2')).toBeInTheDocument();
    expect(r.appels('GET /transitaire/colis?page=2&parPage=20')).toHaveLength(1);
  });

  it('montre un état de chargement tant que la liste n’est pas arrivée', async () => {
    let liberer: () => void = () => {};
    const attente = new Promise<void>((res) => (liberer = res));
    installerReseau({
      ...AUTH,
      [LISTE]: async () => {
        await attente;
        return page([colis('a1')]);
      },
    });
    renderApp('/colis');
    await screen.findByRole('heading', { level: 1, name: 'Colis' });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    liberer();
    await screen.findByText('CODEa1');
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('affiche l’erreur avec un bouton Réessayer qui relance la requête', async () => {
    const r = installerReseau({
      ...AUTH,
      [LISTE]: (_a, n) => (n === 1 ? erreur(500, 'Erreur serveur.') : page([colis('a1')])),
    });
    renderApp('/colis');
    const alerte = await screen.findByRole('alert');
    expect(alerte).toHaveTextContent('Erreur serveur.');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(await screen.findByText('CODEa1')).toBeInTheDocument();
    expect(r.appels(LISTE)).toHaveLength(2);
  });

  it('distingue la liste vide sans filtre de l’absence de résultat avec filtre', async () => {
    installerReseau({
      ...AUTH,
      [LISTE]: page([]),
      'GET /transitaire/colis?mode=AERIEN&page=1&parPage=20': page([]),
    });
    renderApp('/colis');
    expect(await screen.findByText('Aucun colis pour le moment')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Mode'), 'Aérien');
    expect(
      await screen.findByText('Aucun colis ne correspond à votre recherche'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Aucun colis pour le moment')).not.toBeInTheDocument();
  });
});
