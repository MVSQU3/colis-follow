import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Role } from '@colis-follow/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { champsPublics } from './utilisateur.js';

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

type UtilisateurPublic = {
  id: string;
  nom: string;
  telephone: string;
  role: Role;
  nomEntreprise: string | null;
};

/**
 * Rotation : le jeton présenté est révoqué et un nouveau couple de jetons est émis.
 * Renvoie `null` si le jeton est inconnu, expiré ou déjà révoqué.
 * Réutilisation d'un jeton révoqué (vol probable) : toutes les sessions de l'utilisateur
 * sont révoquées.
 */
export async function renouvelerJetons(
  app: FastifyInstance,
  prisma: PrismaClient,
  jetonRenouvellement: string,
): Promise<({ utilisateur: UtilisateurPublic } & Jetons) | null> {
  const maintenant = new Date();
  return prisma.$transaction(async (tx) => {
    const ligne = await tx.refreshToken.findUnique({
      where: { empreinte: empreinteJeton(jetonRenouvellement) },
      select: {
        id: true,
        userId: true,
        expireLe: true,
        revoqueLe: true,
        user: { select: champsPublics },
      },
    });
    if (!ligne) return null;

    const revoquerToutesLesSessions = () =>
      tx.refreshToken.updateMany({
        where: { userId: ligne.userId, revoqueLe: null },
        data: { revoqueLe: maintenant },
      });

    // Rejeu (même d'un jeton expiré depuis) : vol probable, toutes les sessions tombent.
    if (ligne.revoqueLe) {
      await revoquerToutesLesSessions();
      return null;
    }
    if (ligne.expireLe <= maintenant) return null;

    // Révocation conditionnelle : un seul appel peut consommer le jeton, même en parallèle.
    const { count } = await tx.refreshToken.updateMany({
      where: { id: ligne.id, revoqueLe: null },
      data: { revoqueLe: maintenant },
    });
    if (count !== 1) {
      await revoquerToutesLesSessions();
      return null;
    }

    return { utilisateur: ligne.user, ...(await emettreJetons(app, tx, ligne.user)) };
  });
}

/** Déconnexion : révoque le jeton s'il existe et n'est pas déjà révoqué (idempotent). */
export async function revoquerJeton(
  prisma: PrismaClient,
  jetonRenouvellement: string,
): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { empreinte: empreinteJeton(jetonRenouvellement), revoqueLe: null },
    data: { revoqueLe: new Date() },
  });
}
