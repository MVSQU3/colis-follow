import type { ColisClientDto, Statut } from '@colis-follow/shared';

import type { KitTone } from '../theme';

/** Un colis livré n'affiche plus aucun retard (US-05), quoi que renvoie l'API. */
export const estLivre = (colis: Pick<ColisClientDto, 'statut'>): boolean =>
  colis.statut === 'LIVRE';

/** Jours de retard à afficher, `null` si le colis n'est pas en retard ou s'il est livré. */
export function joursRetardAffiches(colis: ColisClientDto): number | null {
  return !estLivre(colis) && colis.retard.enRetard ? colis.retard.joursRetard : null;
}

/** Teinte du badge de statut : livré en succès, le reste en information. */
export const toneStatut = (statut: Statut): KitTone => (statut === 'LIVRE' ? 'success' : 'info');
