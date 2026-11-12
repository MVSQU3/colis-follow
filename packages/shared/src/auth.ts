import { z } from 'zod';
import type { Role } from './roles.js';
import { champTelephone } from './telephone.js';

export const LONGUEUR_MIN_MOT_DE_PASSE = 8;
/** Bornes hautes : évitent de stocker ou de hacher des entrées démesurées. */
export const LONGUEUR_MAX_MOT_DE_PASSE = 128;
export const LONGUEUR_MAX_NOM = 100;

const motDePasseTropLong = `Le mot de passe doit contenir au plus ${LONGUEUR_MAX_MOT_DE_PASSE} caractères.`;

const telephone = champTelephone();

const base = {
  nom: z
    .string({ error: 'Le nom est obligatoire.' })
    .trim()
    .min(1, 'Le nom est obligatoire.')
    .max(LONGUEUR_MAX_NOM, `Le nom doit contenir au plus ${LONGUEUR_MAX_NOM} caractères.`),
  telephone,
  motDePasse: z
    .string({ error: 'Le mot de passe est obligatoire.' })
    .min(
      LONGUEUR_MIN_MOT_DE_PASSE,
      `Le mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`,
    )
    .max(LONGUEUR_MAX_MOT_DE_PASSE, motDePasseTropLong),
};

export const schemaInscription = z.discriminatedUnion(
  'role',
  [
    z.object({
      ...base,
      role: z.literal('CLIENT'),
      /** Ignoré pour un client : seul un transitaire a une entreprise. */
      nomEntreprise: z
        .unknown()
        .optional()
        .transform(() => undefined),
    }),
    z.object({
      ...base,
      role: z.literal('TRANSITAIRE'),
      nomEntreprise: z
        .string({ error: 'Le nom de l’entreprise est obligatoire pour un transitaire.' })
        .trim()
        .min(1, 'Le nom de l’entreprise est obligatoire pour un transitaire.')
        .max(
          LONGUEUR_MAX_NOM,
          `Le nom de l’entreprise doit contenir au plus ${LONGUEUR_MAX_NOM} caractères.`,
        ),
    }),
  ],
  { error: 'Le rôle doit être CLIENT ou TRANSITAIRE.' },
);

export type EntreeInscription = z.infer<typeof schemaInscription>;

export const schemaConnexion = z.object({
  telephone,
  motDePasse: z
    .string({ error: 'Le mot de passe est obligatoire.' })
    .min(1, 'Le mot de passe est obligatoire.')
    .max(LONGUEUR_MAX_MOT_DE_PASSE, motDePasseTropLong),
});

export type EntreeConnexion = z.infer<typeof schemaConnexion>;

/** Longueur maximale acceptée pour un jeton de renouvellement (évite les entrées démesurées). */
export const LONGUEUR_MAX_JETON = 512;

/**
 * Corps de `/auth/renouvellement` et `/auth/deconnexion` côté mobile. Le jeton est facultatif :
 * le web l'envoie dans un cookie httpOnly ; s'il manque des deux côtés, l'API répond 401.
 */
export const schemaJetonRenouvellement = z
  .object({
    jetonRenouvellement: z
      .string({ error: 'Le jeton de renouvellement doit être une chaîne.' })
      .max(LONGUEUR_MAX_JETON, 'Jeton de renouvellement invalide.')
      .optional(),
  })
  .optional();

export type EntreeJetonRenouvellement = z.infer<typeof schemaJetonRenouvellement>;

/** Utilisateur tel que l'API l'expose (téléphone au format E.164). */
export interface UtilisateurPublic {
  id: string;
  nom: string;
  telephone: string;
  role: Role;
  nomEntreprise: string | null;
}

/**
 * Réponse d'inscription, de connexion et de renouvellement. Le web (en-tête `X-Client: web`)
 * reçoit le jeton de renouvellement dans un cookie httpOnly : `jetonRenouvellement` est alors absent.
 */
export interface ReponseAuth {
  utilisateur: UtilisateurPublic;
  jetonAcces: string;
  jetonRenouvellement?: string;
}
