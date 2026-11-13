import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp } from '../erreurs.js';

export const ECHECS_AVANT_BLOCAGE = 5;
export const DUREE_BLOCAGE_MS = 15 * 60 * 1000;
export const MESSAGE_TROP_DE_TENTATIVES =
  'Trop de tentatives de saisie de code. Réessayez dans 15 minutes.';

/*
 * Codes de suivi erronés consécutifs par compte client (ADR 0003). Même algorithme que le
 * blocage de connexion (auth/blocage.ts) : la tentative est réservée AVANT la recherche du
 * code (incrément atomique), si bien que des requêtes parallèles ne dépassent pas 5 essais
 * par fenêtre. Un code inconnu et un code déjà pris comptent de la même façon.
 */

/** Rang de la tentative dans la série d'échecs en cours. */
export interface Tentative {
  rang: number;
}

/**
 * Réserve une tentative. Lève une 429 si le compte est bloqué (sans compter la tentative ni
 * prolonger le blocage) ou si 5 tentatives sont déjà en cours ou échouées.
 *
 * SQL brut : l'incrément conditionnel et la lecture du blocage tiennent en une instruction
 * atomique, ce que l'upsert Prisma ne permet pas. Valeur paramétrée par $queryRaw.
 */
export async function reserverTentative(
  prisma: PrismaClient,
  clientId: string,
): Promise<Tentative> {
  const [ligne] = await prisma.$queryRaw<{ echecs: number; bloque: boolean }[]>`
    INSERT INTO "EchecRattachement" ("clientId", "echecs", "dernierEchecLe")
    VALUES (${clientId}::uuid, 1, now())
    ON CONFLICT ("clientId") DO UPDATE SET
      "echecs" = CASE WHEN "EchecRattachement"."bloqueJusquA" > now()
        THEN "EchecRattachement"."echecs" ELSE "EchecRattachement"."echecs" + 1 END,
      "dernierEchecLe" = CASE WHEN "EchecRattachement"."bloqueJusquA" > now()
        THEN "EchecRattachement"."dernierEchecLe" ELSE now() END
    RETURNING "echecs", COALESCE("bloqueJusquA" > now(), false) AS "bloque"`;

  if (!ligne || ligne.bloque) throw new ErreurHttp(429, MESSAGE_TROP_DE_TENTATIVES);
  if (ligne.echecs > ECHECS_AVANT_BLOCAGE) {
    await bloquer(prisma, clientId);
    throw new ErreurHttp(429, MESSAGE_TROP_DE_TENTATIVES);
  }
  return { rang: ligne.echecs };
}

/** Échec confirmé : la 5e tentative ratée déclenche le blocage. */
export async function enregistrerEchec(
  prisma: PrismaClient,
  clientId: string,
  tentative: Tentative,
): Promise<void> {
  if (tentative.rang >= ECHECS_AVANT_BLOCAGE) await bloquer(prisma, clientId);
}

/**
 * Nouveau rattachement réussi : la série d'échecs repart de zéro. Un blocage en cours est
 * conservé (il a pu être posé par une requête parallèle pendant ce succès).
 */
export async function effacerEchecs(prisma: PrismaClient, clientId: string): Promise<void> {
  await prisma.echecRattachement.deleteMany({
    where: { clientId, OR: [{ bloqueJusquA: null }, { bloqueJusquA: { lte: new Date() } }] },
  });
}

/**
 * Code d'un colis déjà rattaché au compte : la tentative réservée est rendue, sans effacer
 * les échecs (sinon ressaisir son propre code relancerait sans fin la série d'essais).
 */
export async function rendreTentative(prisma: PrismaClient, clientId: string): Promise<void> {
  await prisma.echecRattachement.updateMany({
    where: { clientId, echecs: { gt: 0 } },
    data: { echecs: { decrement: 1 } },
  });
}

async function bloquer(prisma: PrismaClient, clientId: string): Promise<void> {
  await prisma.echecRattachement.updateMany({
    where: { clientId },
    data: { echecs: 0, bloqueJusquA: new Date(Date.now() + DUREE_BLOCAGE_MS) },
  });
}
