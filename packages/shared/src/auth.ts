import { z } from 'zod';
import { normaliserTelephone } from './telephone.js';

export const LONGUEUR_MIN_MOT_DE_PASSE = 8;
/** Bornes hautes : évitent de stocker ou de hacher des entrées démesurées. */
export const LONGUEUR_MAX_MOT_DE_PASSE = 128;
export const LONGUEUR_MAX_NOM = 100;

const motDePasseTropLong = `Le mot de passe doit contenir au plus ${LONGUEUR_MAX_MOT_DE_PASSE} caractères.`;

const telephone = z.string({ error: 'Le téléphone est obligatoire.' }).transform((saisie, ctx) => {
  const normalise = normaliserTelephone(saisie);
  if (!normalise) {
    ctx.addIssue({ code: 'custom', message: 'Numéro de téléphone invalide.' });
    return z.NEVER;
  }
  return normalise;
});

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
