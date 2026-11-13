import type { ColisClientDto, PageColisClient, ReponseColisEnAttente } from '@colis-follow/shared';

import type { GestionnaireSession } from '../session/gestionnaireSession';

type Requete = GestionnaireSession['requeteProtegee'];

/** Nombre de colis enregistrés avec le numéro du client, pas encore rattachés (ADR 0003). */
export async function compterEnAttente(requete: Requete): Promise<number> {
  const { nombre } = await requete<ReponseColisEnAttente>('/client/colis/en-attente');
  return nombre;
}

/** Première page des colis rattachés au compte (#35 ajoutera la pagination et le détail). */
export async function listerMesColis(requete: Requete): Promise<ColisClientDto[]> {
  const page = await requete<PageColisClient>('/client/colis');
  return page.elements;
}

/** Rattache un colis par son code de suivi ; l'API normalise la saisie. */
export function rattacher(requete: Requete, code: string): Promise<ColisClientDto> {
  return requete<ColisClientDto>('/client/colis/rattachement', {
    methode: 'POST',
    corps: { code },
  });
}
