import type { z } from 'zod';

/** Format unique des erreurs de l'API : `{ message }`, plus `champs` pour une validation. */
export interface ReponseErreurApi {
  message: string;
  /** Premier message par champ, clé = chemin pointé (`_` pour la racine). */
  champs?: Record<string, string>;
}

/** Regroupe les problèmes zod par champ (premier message de chaque champ), comme l'API. */
export function erreursParChamp(erreur: z.ZodError): Record<string, string> {
  const champs: Record<string, string> = {};
  for (const issue of erreur.issues) {
    const champ = issue.path.map(String).join('.') || '_';
    champs[champ] ??= issue.message;
  }
  return champs;
}
