import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp } from '../erreurs.js';

export const ECHECS_AVANT_BLOCAGE = 5;
export const DUREE_BLOCAGE_MS = 15 * 60 * 1000;
export const MESSAGE_TROP_DE_TENTATIVES =
  'Trop de tentatives de connexion. Réessayez dans 15 minutes.';

/*
 * Compteur par numéro normalisé, qu'un compte existe ou non : un numéro inconnu se bloque
 * exactement comme un numéro connu, le blocage ne révèle donc pas l'existence d'un compte.
 */

/** Lève une 429 si le numéro est bloqué (même avec le bon mot de passe). */
export async function verifierNonBloque(prisma: PrismaClient, telephone: string): Promise<void> {
  const ligne = await prisma.echecConnexion.findUnique({
    where: { telephone },
    select: { bloqueJusquA: true },
  });
  if (ligne?.bloqueJusquA && ligne.bloqueJusquA > new Date()) {
    throw new ErreurHttp(429, MESSAGE_TROP_DE_TENTATIVES);
  }
}

/** Compte un échec (incrément atomique) ; au 5e échec consécutif, bloque le numéro 15 minutes. */
export async function enregistrerEchec(prisma: PrismaClient, telephone: string): Promise<void> {
  const maintenant = new Date();
  const { echecs } = await prisma.echecConnexion.upsert({
    where: { telephone },
    create: { telephone, echecs: 1, dernierEchecLe: maintenant },
    update: { echecs: { increment: 1 }, dernierEchecLe: maintenant },
    select: { echecs: true },
  });
  if (echecs >= ECHECS_AVANT_BLOCAGE) {
    // Compteur remis à zéro : après le blocage, l'utilisateur dispose de nouveau de 5 essais.
    await prisma.echecConnexion.update({
      where: { telephone },
      data: { echecs: 0, bloqueJusquA: new Date(maintenant.getTime() + DUREE_BLOCAGE_MS) },
    });
  }
}

/** Une connexion réussie remet le compteur à zéro. */
export async function effacerEchecs(prisma: PrismaClient, telephone: string): Promise<void> {
  await prisma.echecConnexion.deleteMany({ where: { telephone } });
}
