import type { ReponseErreurApi } from '@colis-follow/shared';

const MESSAGE_PAR_DEFAUT = 'Une erreur est survenue. Réessayez.';
const MESSAGE_RESEAU = 'Impossible de joindre le serveur. Vérifiez votre connexion.';

/** Erreur renvoyée par l'API (`statut` 0 : serveur injoignable). */
export class ErreurApi extends Error {
  constructor(
    readonly statut: number,
    message: string,
    readonly champs?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ErreurApi';
  }
}

export interface OptionsAppel {
  methode?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  corps?: unknown;
  /** Jeton d'accès, envoyé en `Authorization: Bearer`. */
  jeton?: string | null;
}

/**
 * Appel de l'API, de même origine (proxy Vite en dev). `X-Client: web` demande à l'API de
 * garder le jeton de renouvellement dans un cookie httpOnly, jamais visible du JavaScript.
 */
export async function appelerApi<T>(chemin: string, options: OptionsAppel = {}): Promise<T> {
  const entetes: Record<string, string> = { 'X-Client': 'web' };
  if (options.corps !== undefined) entetes['Content-Type'] = 'application/json';
  if (options.jeton) entetes.Authorization = `Bearer ${options.jeton}`;

  let reponse: Response;
  try {
    reponse = await fetch(chemin, {
      method: options.methode ?? 'GET',
      headers: entetes,
      credentials: 'include',
      body: options.corps === undefined ? undefined : JSON.stringify(options.corps),
    });
  } catch {
    throw new ErreurApi(0, MESSAGE_RESEAU);
  }

  if (reponse.status === 204) return undefined as T;
  const corps: unknown = await reponse.json().catch(() => undefined);
  if (!reponse.ok) {
    const erreur = (corps ?? {}) as Partial<ReponseErreurApi>;
    throw new ErreurApi(
      reponse.status,
      typeof erreur.message === 'string' ? erreur.message : MESSAGE_PAR_DEFAUT,
      erreur.champs,
    );
  }
  return corps as T;
}
