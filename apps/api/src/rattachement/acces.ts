import type { PrismaClient } from '../generated/prisma/client.js';
import { estViolationUnicite } from '../colis/acces.js';

/**
 * Champs renvoyés au client, listés un à un : ni le nom ni le téléphone du destinataire
 * (un code transmis à un tiers ne les révèle pas), et aucun champ ajouté plus tard pour le
 * transitaire ne sort sans être ajouté ici.
 */
const champsColisClient = {
  id: true,
  codeSuivi: true,
  mode: true,
  identifiantTransport: true,
  datePrevueInitiale: true,
  datePrevueCourante: true,
  statut: true,
  creeLe: true,
  livreLe: true,
} as const;

/*
 * Couche d'accès du rattachement (ADR 0003) : le client ne lit un colis qu'à travers son
 * lien (ColisLien.clientId = client du jeton). Avant rattachement, seul un nombre sort.
 */

/**
 * Colis enregistrés avec le téléphone du compte et pas encore rattachés, sans aucun détail.
 * null si le compte du jeton n'existe plus.
 */
export async function compterEnAttente(
  prisma: PrismaClient,
  clientId: string,
): Promise<number | null> {
  const client = await prisma.user.findUnique({
    where: { id: clientId },
    select: { telephone: true },
  });
  if (!client) return null;
  // Les deux numéros sont normalisés à l'enregistrement : l'égalité suffit.
  return prisma.colis.count({
    where: { telephoneClient: client.telephone, lien: { is: null } },
  });
}

/** Colis rattaché au client (lecture filtrée par le lien). */
function lireColisRattache(prisma: PrismaClient, clientId: string, colisId: string) {
  return prisma.colis.findFirst({
    where: { id: colisId, lien: { is: { clientId } } },
    select: champsColisClient,
  });
}

type ColisRattache = NonNullable<Awaited<ReturnType<typeof lireColisRattache>>>;

export type ResultatRattachement =
  | { type: 'cree'; colis: ColisRattache }
  | { type: 'dejaRattache'; colis: ColisRattache }
  /** Code inconnu ou colis d'un autre compte : indiscernables pour l'appelant. */
  | { type: 'refuse' };

/**
 * Rattache au client le colis du code (déjà normalisé). Le premier compte gagne : la
 * contrainte d'unicité sur ColisLien.colisId départage deux rattachements simultanés.
 */
export async function rattacherParCode(
  prisma: PrismaClient,
  clientId: string,
  code: string,
): Promise<ResultatRattachement> {
  const colis = await prisma.colis.findUnique({
    where: { codeSuivi: code },
    select: { id: true, lien: { select: { clientId: true } } },
  });
  // Colis d'un autre compte : refus immédiat, avec le même nombre de requêtes qu'un code
  // inconnu (la durée de la réponse ne trahit pas un code existant).
  if (!colis || (colis.lien && colis.lien.clientId !== clientId)) return { type: 'refuse' };

  let cree = false;
  if (!colis.lien) {
    try {
      await prisma.colisLien.create({ data: { colisId: colis.id, clientId } });
      cree = true;
    } catch (erreur) {
      // Course perdue : le lien vient d'être créé, par ce client ou par un autre.
      if (!estViolationUnicite(erreur)) throw erreur;
    }
  }

  const rattache = await lireColisRattache(prisma, clientId, colis.id);
  if (!rattache) return { type: 'refuse' };
  return { type: cree ? 'cree' : 'dejaRattache', colis: rattache };
}
