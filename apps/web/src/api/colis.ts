import type {
  ColisDto,
  EntreeCreationColis,
  EntreeReportDate,
  EvenementStatut,
  Mode,
  PageColis,
  ReportDateDto,
  Statut,
} from '@colis-follow/shared';
import type { Session } from '../session/sessionContext';

/** Appel authentifié fourni par la session (`useSession().requeteProtegee`). */
export type RequeteProtegee = Session['requeteProtegee'];

export interface FiltresColis {
  statut?: Statut;
  mode?: Mode;
  q?: string;
  page: number;
  parPage: number;
}

const chemin = (id: string) => `/transitaire/colis/${encodeURIComponent(id)}`;

/** Query string dans l'ordre statut, mode, q, page, parPage ; filtres vides omis. */
export function requeteListe({ statut, mode, q, page, parPage }: FiltresColis): string {
  const params = new URLSearchParams();
  if (statut) params.set('statut', statut);
  if (mode) params.set('mode', mode);
  if (q) params.set('q', q);
  params.set('page', String(page));
  params.set('parPage', String(parPage));
  return params.toString();
}

export const listerColis = (requete: RequeteProtegee, filtres: FiltresColis) =>
  requete<PageColis>(`/transitaire/colis?${requeteListe(filtres)}`);

export const creerColis = (requete: RequeteProtegee, entree: EntreeCreationColis) =>
  requete<ColisDto>('/transitaire/colis', { methode: 'POST', corps: entree });

export const lireColis = (requete: RequeteProtegee, id: string) => requete<ColisDto>(chemin(id));

export const lireHistorique = (requete: RequeteProtegee, id: string) =>
  requete<EvenementStatut[]>(`${chemin(id)}/historique`);

export const lireReports = (requete: RequeteProtegee, id: string) =>
  requete<ReportDateDto[]>(`${chemin(id)}/reports`);

export const changerStatut = (
  requete: RequeteProtegee,
  id: string,
  statut: Statut,
  confirmation = false,
) =>
  requete<ColisDto>(`${chemin(id)}/statut`, {
    methode: 'POST',
    corps: confirmation ? { statut, confirmation: true } : { statut },
  });

export const reporterDate = (requete: RequeteProtegee, id: string, entree: EntreeReportDate) =>
  requete<ColisDto>(`${chemin(id)}/report`, { methode: 'POST', corps: entree });
