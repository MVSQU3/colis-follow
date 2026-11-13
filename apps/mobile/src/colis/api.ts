import type {
  ColisClientDto,
  EvenementStatutClient,
  PageColisClient,
  ReponseColisEnAttente,
  ReportDateClientDto,
} from '@colis-follow/shared';

import type { GestionnaireSession } from '../session/gestionnaireSession';

type Requete = GestionnaireSession['requeteProtegee'];

/** Nombre de colis enregistrés avec le numéro du client, pas encore rattachés (ADR 0003). */
export async function compterEnAttente(requete: Requete): Promise<number> {
  const { nombre } = await requete<ReponseColisEnAttente>('/client/colis/en-attente');
  return nombre;
}

/** Une page des colis rattachés au compte, du plus récemment rattaché au plus ancien. */
export function listerMesColis(requete: Requete, page = 1): Promise<PageColisClient> {
  return requete<PageColisClient>(`/client/colis?page=${page}`);
}

const chemin = (id: string) => `/client/colis/${encodeURIComponent(id)}`;

/** Un colis rattaché au compte ; 404 s'il n'existe pas ou appartient à un autre compte. */
export function lireColis(requete: Requete, id: string): Promise<ColisClientDto> {
  return requete<ColisClientDto>(chemin(id));
}

/** Historique des statuts d'un colis rattaché, sans l'auteur. */
export function lireHistorique(requete: Requete, id: string): Promise<EvenementStatutClient[]> {
  return requete<EvenementStatutClient[]>(`${chemin(id)}/historique`);
}

/** Reports de la date prévue d'un colis rattaché, avec leur raison. */
export function lireReports(requete: Requete, id: string): Promise<ReportDateClientDto[]> {
  return requete<ReportDateClientDto[]>(`${chemin(id)}/reports`);
}

/** Rattache un colis par son code de suivi ; l'API normalise la saisie. */
export function rattacher(requete: Requete, code: string): Promise<ColisClientDto> {
  return requete<ColisClientDto>('/client/colis/rattachement', {
    methode: 'POST',
    corps: { code },
  });
}
