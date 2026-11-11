/** Chaîne de statuts commune aérien / maritime (PRD US-03). L'ordre est significatif. */
export const STATUTS = [
  'RECU_EN_CHINE',
  'EXPEDIE',
  'EN_TRANSIT',
  'ARRIVE_PORT_AEROPORT',
  'DEDOUANE',
  'PRET_A_RETIRER',
  'LIVRE',
] as const;

export type Statut = (typeof STATUTS)[number];

export const MODES = ['AERIEN', 'MARITIME'] as const;
export type Mode = (typeof MODES)[number];

export function indexStatut(statut: Statut): number {
  return STATUTS.indexOf(statut);
}

/** Vrai si le passage est le statut immédiatement suivant (sinon confirmation explicite requise). */
export function estTransitionNormale(de: Statut, vers: Statut): boolean {
  return indexStatut(vers) === indexStatut(de) + 1;
}

/**
 * Vrai si le passage saute un statut ou revient en arrière : le transitaire doit confirmer.
 * Le cas `de === vers` (aucun changement) est à refuser avant d'appeler cette fonction.
 */
export function exigeConfirmation(de: Statut, vers: Statut): boolean {
  return !estTransitionNormale(de, vers);
}
