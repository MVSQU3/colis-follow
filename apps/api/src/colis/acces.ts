import {
  exigeConfirmation,
  normaliserTelephone,
  type EntreeCreationColis,
  type EntreeListeColis,
  type Statut,
} from '@colis-follow/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { genererCodeSuivi } from './code-suivi.js';

/*
 * Couche d'accès aux colis du transitaire : chaque lecture ou écriture est filtrée par
 * transitaireId (CLAUDE.md). Les routes n'interrogent jamais prisma.colis directement.
 */

/** Champs d'un colis renvoyés par l'API (transitaire, et client pour ses colis rattachés). */
export const champsColis = {
  id: true,
  codeSuivi: true,
  nomClient: true,
  telephoneClient: true,
  mode: true,
  identifiantTransport: true,
  datePrevueInitiale: true,
  datePrevueCourante: true,
  statut: true,
  creeLe: true,
  livreLe: true,
} as const;

/** Nombre d'essais si un code tiré existe déjà (≈ 2^49 codes : collision très improbable). */
const ESSAIS_CODE_SUIVI = 5;

export function estViolationUnicite(erreur: unknown): boolean {
  return (
    typeof erreur === 'object' && erreur !== null && 'code' in erreur && erreur.code === 'P2002'
  );
}

/** Date « AAAA-MM-JJ » → minuit UTC, tel que stocké dans une colonne @db.Date. */
function versDate(jour: string): Date {
  return new Date(`${jour}T00:00:00.000Z`);
}

/** Crée le colis (statut initial par défaut) et son premier événement, dans une transaction. */
export async function creerColis(
  prisma: PrismaClient,
  transitaireId: string,
  entree: EntreeCreationColis,
) {
  const datePrevue = versDate(entree.datePrevue);
  for (let essai = 1; ; essai++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const colis = await tx.colis.create({
          data: {
            codeSuivi: genererCodeSuivi(),
            transitaireId,
            nomClient: entree.nomClient,
            telephoneClient: entree.telephoneClient,
            mode: entree.mode,
            identifiantTransport: entree.identifiantTransport,
            // La date initiale est figée ici et ne sera plus jamais modifiée.
            datePrevueInitiale: datePrevue,
            datePrevueCourante: datePrevue,
          },
          select: champsColis,
        });
        await tx.evenementStatut.create({
          data: { colisId: colis.id, statut: colis.statut, auteurId: transitaireId },
        });
        return colis;
      });
    } catch (erreur) {
      if (!estViolationUnicite(erreur) || essai >= ESSAIS_CODE_SUIVI) throw erreur;
    }
  }
}

export type ResultatModification =
  | { type: 'ok'; colis: Awaited<ReturnType<typeof creerColis>> }
  | { type: 'introuvable' }
  | { type: 'livre' };

/** Modifie l'identifiant navire/vol d'un colis du transitaire, sauf s'il est livré. */
export async function modifierIdentifiantTransport(
  prisma: PrismaClient,
  transitaireId: string,
  colisId: string,
  identifiantTransport: string | null,
): Promise<ResultatModification> {
  return prisma.$transaction(async (tx) => {
    // Mise à jour conditionnelle : aucune fenêtre entre le contrôle « Livré » et l'écriture.
    const { count } = await tx.colis.updateMany({
      where: { id: colisId, transitaireId, statut: { not: 'LIVRE' } },
      data: { identifiantTransport },
    });
    const colis = await tx.colis.findFirst({
      where: { id: colisId, transitaireId },
      select: champsColis,
    });
    if (!colis) return { type: 'introuvable' };
    if (count === 0) return { type: 'livre' };
    return { type: 'ok', colis };
  });
}

export type ResultatChangementStatut =
  | { type: 'ok'; colis: Awaited<ReturnType<typeof creerColis>> }
  | { type: 'introuvable' }
  | { type: 'livre' }
  | { type: 'identique' }
  | { type: 'confirmation' }
  | { type: 'conflit' };

/**
 * Change le statut d'un colis du transitaire et ajoute l'événement d'historique, dans une
 * transaction. Un saut ou un retour en arrière exige `confirmation`. Un colis livré est figé.
 */
export async function changerStatut(
  prisma: PrismaClient,
  transitaireId: string,
  colisId: string,
  vers: Statut,
  confirmation: boolean,
): Promise<ResultatChangementStatut> {
  return prisma.$transaction(async (tx) => {
    const actuel = await tx.colis.findFirst({
      where: { id: colisId, transitaireId },
      select: { statut: true },
    });
    if (!actuel) return { type: 'introuvable' };
    if (actuel.statut === 'LIVRE') return { type: 'livre' };
    if (actuel.statut === vers) return { type: 'identique' };
    if (exigeConfirmation(actuel.statut, vers) && !confirmation) return { type: 'confirmation' };

    const maintenant = new Date();
    // Mise à jour conditionnée sur le statut lu : une requête concurrente qui l'a déjà
    // changé fait échouer celle-ci (aucun double événement, aucune écriture après « Livré »).
    // Elle verrouille aussi la ligne du colis jusqu'à la fin de la transaction.
    const { count } = await tx.colis.updateMany({
      where: { id: colisId, transitaireId, statut: actuel.statut },
      data: { statut: vers, ...(vers === 'LIVRE' ? { livreLe: maintenant } : {}) },
    });
    if (count === 0) return { type: 'conflit' };

    // Sous ce verrou, les événements du colis sont écrits l'un après l'autre : on garantit
    // une date strictement croissante (même milliseconde, écart d'horloge API / base),
    // seul critère de tri de l'historique.
    const dernier = await tx.evenementStatut.findFirst({
      where: { colisId },
      orderBy: { date: 'desc' },
      select: { date: true },
    });
    const date =
      dernier && dernier.date.getTime() >= maintenant.getTime()
        ? new Date(dernier.date.getTime() + 1)
        : maintenant;
    await tx.evenementStatut.create({
      data: { colisId, statut: vers, auteurId: transitaireId, date },
    });
    const colis = await tx.colis.findFirstOrThrow({
      where: { id: colisId, transitaireId },
      select: champsColis,
    });
    return { type: 'ok', colis };
  });
}

export type ResultatReportDate =
  | { type: 'ok'; colis: Awaited<ReturnType<typeof creerColis>> }
  | { type: 'introuvable' }
  | { type: 'livre' }
  | { type: 'identique' }
  | { type: 'conflit' };

/**
 * Reporte (ou avance) la date prévue courante d'un colis du transitaire et trace le report,
 * dans une transaction. La date initiale n'est jamais modifiée. Un colis livré est figé.
 */
export async function reporterDate(
  prisma: PrismaClient,
  transitaireId: string,
  colisId: string,
  nouvelleDate: string,
  raison: string,
): Promise<ResultatReportDate> {
  const nouvelle = versDate(nouvelleDate);
  return prisma.$transaction(async (tx) => {
    const actuel = await tx.colis.findFirst({
      where: { id: colisId, transitaireId },
      select: { statut: true, datePrevueCourante: true },
    });
    if (!actuel) return { type: 'introuvable' };
    if (actuel.statut === 'LIVRE') return { type: 'livre' };
    if (actuel.datePrevueCourante.getTime() === nouvelle.getTime()) return { type: 'identique' };

    // Mise à jour conditionnée sur la date lue : un report concurrent fait échouer celui-ci,
    // ce qui garantit une « ancienne date » exacte dans le ReportDate.
    const { count } = await tx.colis.updateMany({
      where: {
        id: colisId,
        transitaireId,
        statut: { not: 'LIVRE' },
        datePrevueCourante: actuel.datePrevueCourante,
      },
      // La nouvelle date n'est jamais passée (contrôlé par la route) : le marqueur de
      // notification de retard est remis à vide.
      data: { datePrevueCourante: nouvelle, retardNotifieLe: null },
    });
    if (count === 0) return { type: 'conflit' };

    await tx.reportDate.create({
      data: {
        colisId,
        ancienneDate: actuel.datePrevueCourante,
        nouvelleDate: nouvelle,
        raison,
        auteurId: transitaireId,
      },
    });
    const colis = await tx.colis.findFirstOrThrow({
      where: { id: colisId, transitaireId },
      select: champsColis,
    });
    return { type: 'ok', colis };
  });
}

/** Un colis du transitaire ; null s'il n'existe pas ou appartient à un autre transitaire. */
export async function lireColis(prisma: PrismaClient, transitaireId: string, colisId: string) {
  return prisma.colis.findFirst({ where: { id: colisId, transitaireId }, select: champsColis });
}

/** Reports de date d'un colis du transitaire, du plus ancien au plus récent ; null si introuvable. */
export async function reportsColis(prisma: PrismaClient, transitaireId: string, colisId: string) {
  const colis = await prisma.colis.findFirst({
    where: { id: colisId, transitaireId },
    select: {
      reports: {
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
        select: {
          ancienneDate: true,
          nouvelleDate: true,
          raison: true,
          date: true,
          auteur: { select: { id: true, nom: true } },
        },
      },
    },
  });
  return colis ? colis.reports : null;
}

/** Historique des statuts d'un colis du transitaire, du plus ancien au plus récent ; null si introuvable. */
export async function historiqueColis(
  prisma: PrismaClient,
  transitaireId: string,
  colisId: string,
) {
  const colis = await prisma.colis.findFirst({
    where: { id: colisId, transitaireId },
    select: {
      evenements: {
        orderBy: { date: 'asc' },
        select: { statut: true, date: true, auteur: { select: { id: true, nom: true } } },
      },
    },
  });
  return colis ? colis.evenements : null;
}

/** Nombre minimal de chiffres pour chercher une fin de numéro (évite de tout faire correspondre). */
const CHIFFRES_MIN_RECHERCHE_TELEPHONE = 4;

/** Échappe les jokers de LIKE (`%`, `_` et l'échappement `\`) : Prisma ne le fait pas pour `contains`. */
function echapperLike(texte: string): string {
  return texte.replace(/[\\%_]/g, (caractere) => `\\${caractere}`);
}

/** Saisie qui ressemble à un numéro de téléphone : chiffres, espaces, +, (, ), point et tiret. */
const RESSEMBLE_A_UN_TELEPHONE = /^[\d\s+().-]+$/;

/** Recherche libre : nom (partiel, sans casse), code de suivi (partiel) ou téléphone. */
function filtreRecherche(q: string): Prisma.ColisWhereInput[] {
  const conditions: Prisma.ColisWhereInput[] = [
    { nomClient: { contains: echapperLike(q), mode: 'insensitive' } },
    { codeSuivi: { contains: echapperLike(q.toUpperCase()) } },
  ];
  // Un code de suivi contient aussi des chiffres : le téléphone n'est cherché que pour une saisie
  // qui ressemble à un numéro.
  if (!RESSEMBLE_A_UN_TELEPHONE.test(q)) return conditions;
  // Numéro complet saisi au format local ou international : comparé une fois normalisé.
  const telephone = normaliserTelephone(q);
  if (telephone) conditions.push({ telephoneClient: telephone });
  // Numéro partiel (ex. les derniers chiffres) : recherché parmi les chiffres stockés.
  const chiffres = q.replace(/\D/g, '');
  if (chiffres.length >= CHIFFRES_MIN_RECHERCHE_TELEPHONE) {
    conditions.push({ telephoneClient: { contains: chiffres } });
  }
  return conditions;
}

/** Page de colis du transitaire, filtrée et triée du plus récent au plus ancien, avec le total. */
export async function listerColis(
  prisma: PrismaClient,
  transitaireId: string,
  { statut, mode, q, page, parPage }: EntreeListeColis,
) {
  const where: Prisma.ColisWhereInput = {
    transitaireId,
    ...(statut && { statut }),
    ...(mode && { mode }),
    ...(q && { OR: filtreRecherche(q) }),
  };
  const [total, elements] = await prisma.$transaction([
    prisma.colis.count({ where }),
    prisma.colis.findMany({
      where,
      orderBy: [{ creeLe: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * parPage,
      take: parPage,
      select: champsColis,
    }),
  ]);
  return { elements, total };
}
