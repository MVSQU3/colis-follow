/** Délai au-delà duquel le serveur est considéré comme injoignable. */
export const DELAI_PAR_DEFAUT_MS = 15_000;

export interface OptionsAppel {
  methode?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  corps?: unknown;
  /** Jeton d'accès, envoyé en `Authorization: Bearer`. */
  jeton?: string | null;
  delaiMs?: number;
}

/**
 * Appel de l'API depuis le mobile : JSON, sans cookie ni `X-Client: web` (le jeton de
 * renouvellement voyage dans le corps, ADR 0006). Toute erreur devient une `ErreurApi`.
 */
export async function appelerApi<T>(_chemin: string, _options: OptionsAppel = {}): Promise<T> {
  throw new Error('non implémenté');
}
