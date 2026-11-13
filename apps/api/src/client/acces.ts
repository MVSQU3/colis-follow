import type { EntreeListeColisClient } from '@colis-follow/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

/*
 * Couche d'accès aux colis du client (ADR 0003) : chaque lecture est filtrée par le lien
 * (ColisLien.clientId = client du jeton). Les routes n'interrogent jamais prisma.colis
 * directement.
 */

/**
 * Champs renvoyés au client, listés un à un : ni le nom ni le téléphone du destinataire
 * (un code transmis à un tiers ne les révèle pas), et aucun champ ajouté plus tard pour le
 * transitaire ne sort sans être ajouté ici. Du transitaire, seul le nom de l'entreprise sort.
 */
export const champsColisClient = {
  id: true,
  codeSuivi: true,
  mode: true,
  identifiantTransport: true,
  datePrevueInitiale: true,
  datePrevueCourante: true,
  statut: true,
  creeLe: true,
  livreLe: true,
  transitaire: { select: { nomEntreprise: true } },
} as const satisfies Prisma.ColisSelect;

/** Filtre de tout colis lu par le client : rattaché à son compte. */
function rattacheAu(clientId: string): Prisma.ColisWhereInput {
  return { lien: { is: { clientId } } };
}

/** Un colis rattaché au client ; null s'il n'existe pas ou n'est pas rattaché à ce client. */
export function lireColisClient(prisma: PrismaClient, clientId: string, colisId: string) {
  return prisma.colis.findFirst({
    where: { id: colisId, ...rattacheAu(clientId) },
    select: champsColisClient,
  });
}

/** Page des colis rattachés au client, du dernier rattaché au premier, avec le total. */
export async function listerColisClient(
  prisma: PrismaClient,
  clientId: string,
  { page, parPage }: EntreeListeColisClient,
) {
  const where = rattacheAu(clientId);
  const [total, elements] = await prisma.$transaction([
    prisma.colis.count({ where }),
    prisma.colis.findMany({
      where,
      orderBy: [{ lien: { rattacheLe: 'desc' } }, { id: 'desc' }],
      skip: (page - 1) * parPage,
      take: parPage,
      select: champsColisClient,
    }),
  ]);
  return { elements, total };
}

/** Historique des statuts d'un colis du client, sans auteur ; null si introuvable. */
export async function historiqueColisClient(
  prisma: PrismaClient,
  clientId: string,
  colisId: string,
) {
  const colis = await prisma.colis.findFirst({
    where: { id: colisId, ...rattacheAu(clientId) },
    select: { evenements: { orderBy: { date: 'asc' }, select: { statut: true, date: true } } },
  });
  return colis ? colis.evenements : null;
}

/** Reports de date d'un colis du client, avec la raison et sans auteur ; null si introuvable. */
export async function reportsColisClient(prisma: PrismaClient, clientId: string, colisId: string) {
  const colis = await prisma.colis.findFirst({
    where: { id: colisId, ...rattacheAu(clientId) },
    select: {
      reports: {
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
        select: { ancienneDate: true, nouvelleDate: true, raison: true, date: true },
      },
    },
  });
  return colis ? colis.reports : null;
}
