import type { Retard } from './retard.js';
import type { Mode, Statut } from './statuts.js';

/*
 * Formes des réponses JSON de l'API colis (espaces transitaire et client), partagées avec les apps.
 * Dates de jour au format « AAAA-MM-JJ », horodatages en ISO 8601.
 */

export interface AuteurDto {
  id: string;
  nom: string;
}

export interface ColisDto {
  id: string;
  codeSuivi: string;
  nomClient: string;
  telephoneClient: string;
  mode: Mode;
  identifiantTransport: string | null;
  datePrevueInitiale: string;
  datePrevueCourante: string;
  statut: Statut;
  creeLe: string;
  livreLe: string | null;
  retard: Retard;
}

export interface PageColis {
  elements: ColisDto[];
  total: number;
  page: number;
  parPage: number;
}

export interface EvenementStatut {
  statut: Statut;
  date: string;
  auteur: AuteurDto;
}

export interface ReportDateDto {
  ancienneDate: string;
  nouvelleDate: string;
  raison: string;
  date: string;
  auteur: AuteurDto;
}

/** Nombre de colis enregistrés avec le téléphone du client et pas encore rattachés. */
export interface ReponseColisEnAttente {
  nombre: number;
}

/**
 * Colis vu par le client rattaché : sans le nom ni le téléphone du destinataire, avec le nom
 * de l'entreprise du transitaire.
 */
export type ColisClientDto = Omit<ColisDto, 'nomClient' | 'telephoneClient'> & {
  entrepriseTransitaire: string | null;
};

export interface PageColisClient {
  elements: ColisClientDto[];
  total: number;
  page: number;
  parPage: number;
}

/** Historique et reports vus par le client : sans l'auteur (identifiants du transitaire). */
export type EvenementStatutClient = Omit<EvenementStatut, 'auteur'>;
export type ReportDateClientDto = Omit<ReportDateDto, 'auteur'>;
