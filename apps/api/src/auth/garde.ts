import type { FastifyRequest } from 'fastify';
import type { Role } from '@colis-follow/shared';
import { ErreurHttp } from '../erreurs.js';

export const MESSAGE_NON_AUTHENTIFIE = 'Authentification requise.';
export const MESSAGE_ACCES_REFUSE = 'Accès refusé.';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { role: Role };
    user: { sub: string; role: Role };
  }
}

/**
 * Garde réutilisable : jeton d'accès valide (signature HS256, non expiré) → sinon 401 ;
 * rôle attendu → sinon 403. À poser en hook `onRequest` sur un espace de routes.
 */
export function exigerRole(role: Role) {
  return async function gardeRole(requete: FastifyRequest): Promise<void> {
    try {
      await requete.jwtVerify();
    } catch {
      throw new ErreurHttp(401, MESSAGE_NON_AUTHENTIFIE);
    }
    if (requete.user.role !== role) throw new ErreurHttp(403, MESSAGE_ACCES_REFUSE);
  };
}
