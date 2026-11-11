import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Role } from '@colis-follow/shared';
import type { Prisma } from '../generated/prisma/client.js';

export const DUREE_JETON_ACCES_S = 15 * 60;
export const DUREE_JETON_RENOUVELLEMENT_MS = 30 * 24 * 60 * 60 * 1000;

export interface Jetons {
  jetonAcces: string;
  jetonRenouvellement: string;
}

/** Empreinte stockée en base : le jeton de renouvellement n'est jamais conservé en clair. */
export function empreinteJeton(jeton: string): string {
  return createHash('sha256').update(jeton).digest('hex');
}

/**
 * Émet un jeton d'accès (JWT 15 min) et un jeton de renouvellement (haché en base).
 * `prisma` peut être un client de transaction.
 */
export async function emettreJetons(
  app: FastifyInstance,
  prisma: Prisma.TransactionClient,
  utilisateur: { id: string; role: Role },
): Promise<Jetons> {
  const jetonAcces = app.jwt.sign(
    { role: utilisateur.role },
    { sub: utilisateur.id, expiresIn: DUREE_JETON_ACCES_S },
  );
  const jetonRenouvellement = randomBytes(32).toString('base64url');
  await prisma.refreshToken.create({
    data: {
      userId: utilisateur.id,
      empreinte: empreinteJeton(jetonRenouvellement),
      expireLe: new Date(Date.now() + DUREE_JETON_RENOUVELLEMENT_MS),
    },
  });
  return { jetonAcces, jetonRenouvellement };
}
