import type { ReponseErreurApi } from '@colis-follow/shared';

import { urlApi } from './config';
import { ErreurApi, MESSAGE_INJOIGNABLE, MESSAGE_PAR_DEFAUT } from './erreurs';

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
export async function appelerApi<T>(chemin: string, options: OptionsAppel = {}): Promise<T> {
  const url = urlApi() + chemin;
  const entetes: Record<string, string> = { Accept: 'application/json' };
  if (options.corps !== undefined) entetes['Content-Type'] = 'application/json';
  if (options.jeton) entetes.Authorization = `Bearer ${options.jeton}`;

  const abandon = new AbortController();
  const minuterie = setTimeout(() => abandon.abort(), options.delaiMs ?? DELAI_PAR_DEFAUT_MS);
  let reponse: Response;
  try {
    reponse = await fetch(url, {
      method: options.methode ?? 'GET',
      headers: entetes,
      body: options.corps === undefined ? undefined : JSON.stringify(options.corps),
      signal: abandon.signal,
    });
  } catch {
    throw new ErreurApi(0, MESSAGE_INJOIGNABLE);
  } finally {
    clearTimeout(minuterie);
  }

  if (reponse.status === 204) return undefined as T;
  const corps: unknown = await reponse.json().catch(() => undefined);
  // 2xx illisible (portail captif, proxy) : erreur typée plutôt qu'un `undefined` silencieux.
  if (reponse.ok && corps === undefined) throw new ErreurApi(reponse.status, MESSAGE_PAR_DEFAUT);
  if (!reponse.ok) {
    const erreur = (corps ?? {}) as Partial<ReponseErreurApi>;
    throw new ErreurApi(
      reponse.status,
      typeof erreur.message === 'string' ? erreur.message : MESSAGE_PAR_DEFAUT,
      erreur.champs,
      reponse.status === 429 ? attenteDepuis(reponse.headers.get('Retry-After')) : undefined,
    );
  }
  return corps as T;
}

/** `Retry-After` en secondes entières ; une date HTTP ou une valeur illisible est ignorée. */
function attenteDepuis(entete: string | null): number | undefined {
  return entete && /^\d+$/.test(entete.trim()) ? Number(entete.trim()) : undefined;
}
