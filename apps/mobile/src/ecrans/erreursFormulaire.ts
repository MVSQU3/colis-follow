import { ErreurApi, MESSAGE_PAR_DEFAUT } from '../api/erreurs';

export interface ErreursFormulaire {
  /** Messages affichés sous les champs. */
  champs: Record<string, string>;
  /** Message affiché dans l'alerte au-dessus du formulaire. */
  alerte: string | null;
}

export const SANS_ERREUR: ErreursFormulaire = { champs: {}, alerte: null };

/**
 * Répartit une erreur de l'API : erreurs de champs sous les champs, le reste dans l'alerte.
 * `champParStatut` place le message d'un statut donné sous un champ (ex. 409 → téléphone).
 */
export function erreursDepuisApi(
  erreur: unknown,
  champParStatut: Record<number, string> = {},
): ErreursFormulaire {
  if (!(erreur instanceof ErreurApi)) return { champs: {}, alerte: MESSAGE_PAR_DEFAUT };
  const champ = champParStatut[erreur.statut];
  if (champ) return { champs: { [champ]: erreur.message }, alerte: null };
  const { _: racine, ...champs } = erreur.champs ?? {};
  if (Object.keys(champs).length > 0) return { champs, alerte: racine ?? null };
  return { champs: {}, alerte: racine ?? erreur.message };
}
