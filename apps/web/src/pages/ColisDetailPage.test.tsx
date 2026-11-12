import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '../test/renderApp';
import { erreur, installerReseau, session, type Appel } from '../test/reseau';

afterEach(() => vi.unstubAllGlobals());

/**
 * Contrat : champ date = <input type="date"> libellé « Nouvelle date » (TextField MUI, pas le
 * DateFields du kit) ; changement de statut libre = bouton « Changer le statut… » ouvrant un
 * dialogue avec select « Nouveau statut » et bouton « Valider » ; confirmation = dialogue
 * avec bouton « Confirmer » / « Annuler ».
 */
const D = '/transitaire/colis/c1';
const AUTH = { 'POST /auth/renouvellement': session() };
const colis = (extra: Record<string, unknown> = {}) => ({
  id: 'c1',
  codeSuivi: 'ABC123XYZ9',
  nomClient: 'Awa Traoré',
  telephoneClient: '+2250700000000',
  mode: 'MARITIME',
  identifiantTransport: null,
  datePrevueInitiale: '2026-12-01',
  datePrevueCourante: '2026-12-01',
  statut: 'EXPEDIE',
  creeLe: '2026-11-01T10:00:00.000Z',
  livreLe: null,
  retard: { enRetard: false, joursRetard: 0, retardCumuleJours: 0 },
  ...extra,
});
const ok = (corps: unknown) => ({ statut: 200, corps });
const auteur = { id: 'u1', nom: 'Awa Diallo' };
const base = (c = colis()) => ({
  ...AUTH,
  [`GET ${D}`]: ok(c),
  [`GET ${D}/historique`]: ok([
    { statut: 'RECU_EN_CHINE', date: '2026-11-01T10:00:00.000Z', auteur },
    {
      statut: 'EXPEDIE',
      date: '2026-11-02T10:00:00.000Z',
      auteur: { id: 'u9', nom: 'Moussa Kane' },
    },
  ]),
  [`GET ${D}/reports`]: ok([]),
});

async function ouvrir(routes: Record<string, never> | object = base()) {
  const r = installerReseau(routes as Parameters<typeof installerReseau>[0]);
  renderApp('/colis/c1');
  await screen.findByRole('heading', { level: 1, name: /ABC123XYZ9/ });
  return r;
}
const clic = (nom: string | RegExp) => userEvent.click(screen.getByRole('button', { name: nom }));

describe('Détail : affichage', () => {
  it('affiche l’en-tête du colis et son historique des statuts', async () => {
    await ouvrir();
    expect(screen.getByText('Awa Traoré')).toBeInTheDocument();
    expect(screen.getByText('Maritime')).toBeInTheDocument();
    expect(screen.getAllByText('Expédié').length).toBeGreaterThan(0);
    const histo = screen.getByText('Historique des statuts').closest('section')!;
    expect(within(histo).getByText('Reçu en Chine')).toBeInTheDocument();
    expect(within(histo).getByText('Expédié')).toBeInTheDocument();
    expect(within(histo).getByText(/Awa Diallo/)).toBeInTheDocument();
    expect(within(histo).getByText(/Moussa Kane/)).toBeInTheDocument();
  });

  it('affiche les reports (ancienne → nouvelle date, raison) ou « Aucun report »', async () => {
    await ouvrir();
    expect(screen.getByText('Aucun report')).toBeInTheDocument();
  });

  it('liste les reports existants avec leur raison', async () => {
    await ouvrir({
      ...base(colis({ datePrevueCourante: '2026-12-10' })),
      [`GET ${D}/reports`]: ok([
        {
          ancienneDate: '2026-12-01',
          nouvelleDate: '2026-12-10',
          raison: 'Tempête au port',
          date: '2026-11-05T10:00:00.000Z',
          auteur,
        },
      ]),
    });
    const section = screen.getByText('Reports de date').closest('section')!;
    expect(within(section).getByText(/Tempête au port/)).toBeInTheDocument();
    expect(screen.queryByText('Aucun report')).not.toBeInTheDocument();
  });

  it('signale le retard', async () => {
    await ouvrir(base(colis({ retard: { enRetard: true, joursRetard: 4, retardCumuleJours: 4 } })));
    expect(screen.getByText('En retard de 4 j')).toBeInTheDocument();
  });

  it('colis introuvable : message et lien vers la liste', async () => {
    installerReseau({
      ...AUTH,
      [`GET ${D}`]: erreur(404, 'Colis introuvable.'),
      [`GET ${D}/historique`]: erreur(404, 'Colis introuvable.'),
      [`GET ${D}/reports`]: erreur(404, 'Colis introuvable.'),
    });
    renderApp('/colis/c1');
    expect(await screen.findByText('Colis introuvable')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /liste des colis/i })).toHaveAttribute(
      'href',
      '/colis',
    );
  });

  it('chargement : placeholder occupé, puis contenu', async () => {
    let liberer: () => void = () => {};
    const attente = new Promise<void>((res) => (liberer = res));
    installerReseau({
      ...base(),
      [`GET ${D}`]: async () => {
        await attente;
        return ok(colis());
      },
    });
    renderApp('/colis/c1');
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).not.toBeNull());
    liberer();
    await screen.findByRole('heading', { level: 1, name: /ABC123XYZ9/ });
  });

  it('erreur : alerte et bouton Réessayer qui recharge', async () => {
    installerReseau({
      ...base(),
      [`GET ${D}`]: (_a, n) => (n === 1 ? erreur(500, 'Erreur serveur.') : ok(colis())),
    });
    renderApp('/colis/c1');
    expect(await screen.findByRole('alert')).toHaveTextContent('Erreur serveur.');
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /ABC123XYZ9/ }),
    ).toBeInTheDocument();
  });
});

describe('Détail : changement de statut', () => {
  it('« Passer à » envoie le statut suivant sans confirmation ni dialogue', async () => {
    let statut = 'EXPEDIE';
    const r = await ouvrir({
      ...base(),
      [`GET ${D}`]: () => ok(colis({ statut })),
      [`POST ${D}/statut`]: () => {
        statut = 'EN_TRANSIT';
        return ok(colis({ statut }));
      },
    });
    await clic('Passer à : En transit');
    await waitFor(() => expect(r.appels(`POST ${D}/statut`)).toHaveLength(1));
    const corps = r.appels(`POST ${D}/statut`)[0]!.corps as Record<string, unknown>;
    expect(corps.statut).toBe('EN_TRANSIT');
    expect(corps.confirmation ?? false).toBe(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('Passer à : Arrivé au port/aéroport')).toBeInTheDocument();
  });

  async function changerVers(libelle: string) {
    await clic('Changer le statut…');
    const dialogue = await screen.findByRole('dialog');
    await userEvent.selectOptions(within(dialogue).getByLabelText('Nouveau statut'), libelle);
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Valider' }));
  }

  it('un saut demande confirmation puis envoie confirmation:true', async () => {
    const r = await ouvrir({ ...base(), [`POST ${D}/statut`]: ok(colis({ statut: 'DEDOUANE' })) });
    await changerVers('Dédouané');
    const confirmation = await screen.findByRole('dialog', {}, { timeout: 2000 });
    expect(r.appels(`POST ${D}/statut`)).toHaveLength(0);
    await userEvent.click(within(confirmation).getByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(r.appels(`POST ${D}/statut`)).toHaveLength(1));
    expect(r.appels(`POST ${D}/statut`)[0]!.corps).toEqual({
      statut: 'DEDOUANE',
      confirmation: true,
    });
  });

  it('un retour en arrière annulé n’envoie rien', async () => {
    const r = await ouvrir();
    await changerVers('Reçu en Chine');
    await screen.findByRole('button', { name: 'Confirmer' });
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(r.appels(`POST ${D}/statut`)).toHaveLength(0);
  });

  it('si l’API exige la confirmation (409 champs.confirmation), demande puis renvoie confirmé', async () => {
    const r = await ouvrir({
      ...base(),
      [`POST ${D}/statut`]: (a: Appel) =>
        (a.corps as { confirmation?: boolean }).confirmation
          ? ok(colis({ statut: 'EN_TRANSIT' }))
          : erreur(409, 'Confirmez.', { confirmation: 'Confirmation requise.' }),
    });
    await clic('Passer à : En transit');
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmer' }));
    await waitFor(() => expect(r.appels(`POST ${D}/statut`)).toHaveLength(2));
    expect(r.appels(`POST ${D}/statut`)[1]!.corps).toEqual({
      statut: 'EN_TRANSIT',
      confirmation: true,
    });
  });

  it('un conflit concurrent (409 sans champs) affiche une alerte et un bouton Recharger', async () => {
    await ouvrir({
      ...base(),
      [`POST ${D}/statut`]: erreur(409, 'Le statut du colis a changé entre-temps.'),
    });
    await clic('Passer à : En transit');
    expect(await screen.findByRole('alert')).toHaveTextContent('a changé entre-temps');
    expect(screen.getByRole('button', { name: 'Recharger' })).toBeInTheDocument();
  });

  it('colis livré : aucune action et message explicatif', async () => {
    await ouvrir(base(colis({ statut: 'LIVRE', livreLe: '2026-11-10T10:00:00.000Z' })));
    expect(screen.getByText('Ce colis est livré : il n’est plus modifiable.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Passer à/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Changer le statut…' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reporter la date' })).not.toBeInTheDocument();
  });
});

describe('Détail : report de la date', () => {
  async function ouvrirDialogue() {
    await clic('Reporter la date');
    return screen.findByRole('dialog');
  }

  it('refuse une raison vide sans appeler l’API', async () => {
    const r = await ouvrir();
    const d = await ouvrirDialogue();
    fireEvent.change(within(d).getByLabelText('Nouvelle date'), {
      target: { value: '2026-12-20' },
    });
    await userEvent.click(within(d).getByRole('button', { name: 'Reporter' }));
    expect(await within(d).findByText('La raison du report est obligatoire.')).toBeInTheDocument();
    expect(r.appels(`POST ${D}/report`)).toHaveLength(0);
  });

  it('reporte : envoie nouvelleDate et raison, ferme le dialogue, affiche date et report', async () => {
    let reporte = false;
    const r = await ouvrir({
      ...base(),
      [`GET ${D}`]: () => ok(colis({ datePrevueCourante: reporte ? '2026-12-20' : '2026-12-01' })),
      [`GET ${D}/reports`]: () =>
        ok(
          reporte
            ? [
                {
                  ancienneDate: '2026-12-01',
                  nouvelleDate: '2026-12-20',
                  raison: 'Grève au port',
                  date: '2026-11-12T10:00:00.000Z',
                  auteur,
                },
              ]
            : [],
        ),
      [`POST ${D}/report`]: () => {
        reporte = true;
        return ok(colis({ datePrevueCourante: '2026-12-20' }));
      },
    });
    const d = await ouvrirDialogue();
    fireEvent.change(within(d).getByLabelText('Nouvelle date'), {
      target: { value: '2026-12-20' },
    });
    await userEvent.type(within(d).getByLabelText('Raison'), 'Grève au port');
    await userEvent.click(within(d).getByRole('button', { name: 'Reporter' }));
    await waitFor(() => expect(r.appels(`POST ${D}/report`)).toHaveLength(1));
    expect(r.appels(`POST ${D}/report`)[0]!.corps).toEqual({
      nouvelleDate: '2026-12-20',
      raison: 'Grève au port',
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText(/Grève au port/)).toBeInTheDocument();
    expect(screen.queryByText('Aucun report')).not.toBeInTheDocument();
  });

  it('affiche l’erreur de l’API sur le champ Nouvelle date', async () => {
    await ouvrir({
      ...base(),
      [`POST ${D}/report`]: erreur(400, 'Données invalides.', {
        nouvelleDate: 'La date prévue ne peut pas être dans le passé.',
      }),
    });
    const d = await ouvrirDialogue();
    fireEvent.change(within(d).getByLabelText('Nouvelle date'), {
      target: { value: '2026-12-20' },
    });
    await userEvent.type(within(d).getByLabelText('Raison'), 'Motif');
    await userEvent.click(within(d).getByRole('button', { name: 'Reporter' }));
    expect(
      await within(d).findByText('La date prévue ne peut pas être dans le passé.'),
    ).toBeInTheDocument();
  });
});
