import type { Statut } from './statuts.js';

/*
 * Règle RG-02 : un colis est en retard s'il n'est pas livré et que sa date prévue courante est
 * dépassée. Le retard cumulé se mesure par rapport à la date initiale. Les jours sont des jours
 * UTC « AAAA-MM-JJ » (les dates prévues sont stockées sans heure).
 */

const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

/** Jour UTC d'un instant, au format « AAAA-MM-JJ ». */
export function jourUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Nombre de jours de `debut` à `fin` (jours « AAAA-MM-JJ »), négatif si `fin` précède `debut`. */
function joursEntre(debut: string, fin: string): number {
  return Math.round(
    (Date.parse(`${fin}T00:00:00.000Z`) - Date.parse(`${debut}T00:00:00.000Z`)) / MS_PAR_JOUR,
  );
}

export type ColisPourRetard = {
  statut: Statut;
  datePrevueInitiale: string;
  datePrevueCourante: string;
  livreLe: Date | string | null;
};

export type Retard = {
  /** Non livré et date prévue courante dépassée (le jour même n'est pas un retard). */
  enRetard: boolean;
  /** Jours écoulés depuis la date prévue courante, 0 si le colis n'est pas en retard. */
  joursRetard: number;
  /**
   * Écart avec la date initiale : jusqu'à la livraison pour un colis livré, sinon jusqu'à la plus
   * tardive de la date prévue courante et d'aujourd'hui. Jamais négatif.
   */
  retardCumuleJours: number;
};

/** Calcule le retard d'un colis à la date `aujourdhui` (« AAAA-MM-JJ », jour UTC). */
export function calculerRetard(colis: ColisPourRetard, aujourdhui: string): Retard {
  const livre = colis.statut === 'LIVRE';
  const enRetard = !livre && colis.datePrevueCourante < aujourdhui;
  // Colis livré sans date de livraison (données anciennes) : retard figé sur la date courante.
  const reference = livre
    ? colis.livreLe !== null
      ? jourUtc(new Date(colis.livreLe))
      : colis.datePrevueCourante
    : colis.datePrevueCourante > aujourdhui
      ? colis.datePrevueCourante
      : aujourdhui;
  return {
    enRetard,
    joursRetard: enRetard ? joursEntre(colis.datePrevueCourante, aujourdhui) : 0,
    retardCumuleJours: Math.max(0, joursEntre(colis.datePrevueInitiale, reference)),
  };
}

export const MESSAGE_DATE_PASSEE = 'La date prévue ne peut pas être dans le passé.';

/** Vrai si le jour « AAAA-MM-JJ » précède le jour UTC de `maintenant` (aujourd'hui n'est pas passé). */
export function estDatePassee(date: string, maintenant: Date = new Date()): boolean {
  return date < jourUtc(maintenant);
}
