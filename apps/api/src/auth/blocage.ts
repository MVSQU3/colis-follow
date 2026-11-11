import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp } from '../erreurs.js';

export const ECHECS_AVANT_BLOCAGE = 5;
export const DUREE_BLOCAGE_MS = 15 * 60 * 1000;
export const MESSAGE_TROP_DE_TENTATIVES =
  'Trop de tentatives de connexion. Réessayez dans 15 minutes.';

/*
 * Compteur par numéro normalisé, qu'un compte existe ou non : un numéro inconnu se bloque
 * exactement comme un numéro connu, le blocage ne révèle donc pas l'existence d'un compte.
 *
 * La tentative est réservée AVANT la vérification du mot de passe (incrément atomique) :
 * des requêtes envoyées en parallèle ne peuvent pas dépasser 5 essais par fenêtre.
 */

/** Résultat d'une réservation : rang de la tentative dans la série d'échecs en cours. */
export interface Tentative {
  rang: number;
}

/**
 * Réserve une tentative de connexion. Lève une 429 si le numéro est bloqué (sans compter
 * la tentative ni prolonger le blocage) ou si 5 tentatives sont déjà en cours ou échouées.
 *
 * SQL brut justifié : l'incrément conditionnel (sauf si bloqué) et la lecture du blocage
 * doivent tenir en une seule instruction atomique, ce que l'upsert Prisma ne permet pas.
 * Valeur paramétrée par le gabarit $queryRaw (aucune concaténation).
 */
export async function reserverTentative(
  prisma: PrismaClient,
  telephone: string,
): Promise<Tentative> {
  const [ligne] = await prisma.$queryRaw<{ echecs: number; bloque: boolean }[]>`
    INSERT INTO "EchecConnexion" ("telephone", "echecs", "dernierEchecLe")
    VALUES (${telephone}, 1, now())
    ON CONFLICT ("telephone") DO UPDATE SET
      "echecs" = CASE WHEN "EchecConnexion"."bloqueJusquA" > now()
        THEN "EchecConnexion"."echecs" ELSE "EchecConnexion"."echecs" + 1 END,
      "dernierEchecLe" = CASE WHEN "EchecConnexion"."bloqueJusquA" > now()
        THEN "EchecConnexion"."dernierEchecLe" ELSE now() END
    RETURNING "echecs", COALESCE("bloqueJusquA" > now(), false) AS "bloque"`;

  if (!ligne || ligne.bloque) throw new ErreurHttp(429, MESSAGE_TROP_DE_TENTATIVES);
  if (ligne.echecs > ECHECS_AVANT_BLOCAGE) {
    await bloquer(prisma, telephone);
    throw new ErreurHttp(429, MESSAGE_TROP_DE_TENTATIVES);
  }
  return { rang: ligne.echecs };
}

/** Échec de la tentative réservée : au 5e échec consécutif, le numéro est bloqué 15 minutes. */
export async function enregistrerEchec(
  prisma: PrismaClient,
  telephone: string,
  tentative: Tentative,
): Promise<void> {
  if (tentative.rang >= ECHECS_AVANT_BLOCAGE) await bloquer(prisma, telephone);
}

/** Une connexion réussie remet le compteur à zéro. */
export async function effacerEchecs(prisma: PrismaClient, telephone: string): Promise<void> {
  await prisma.echecConnexion.deleteMany({ where: { telephone } });
}

/** Compteur remis à zéro : après le blocage, l'utilisateur dispose de nouveau de 5 essais. */
async function bloquer(prisma: PrismaClient, telephone: string): Promise<void> {
  await prisma.echecConnexion.updateMany({
    where: { telephone },
    data: { echecs: 0, bloqueJusquA: new Date(Date.now() + DUREE_BLOCAGE_MS) },
  });
}
