import { z } from 'zod';
import { normaliserTelephone } from './telephone.js';

export const LONGUEUR_MIN_MOT_DE_PASSE = 8;

const telephone = z.string({ error: 'Le téléphone est obligatoire.' }).transform((saisie, ctx) => {
  const normalise = normaliserTelephone(saisie);
  if (!normalise) {
    ctx.addIssue({ code: 'custom', message: 'Numéro de téléphone invalide.' });
    return z.NEVER;
  }
  return normalise;
});

const base = {
  nom: z.string({ error: 'Le nom est obligatoire.' }).trim().min(1, 'Le nom est obligatoire.'),
  telephone,
  motDePasse: z
    .string({ error: 'Le mot de passe est obligatoire.' })
    .min(
      LONGUEUR_MIN_MOT_DE_PASSE,
      `Le mot de passe doit contenir au moins ${LONGUEUR_MIN_MOT_DE_PASSE} caractères.`,
    ),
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
        .min(1, 'Le nom de l’entreprise est obligatoire pour un transitaire.'),
    }),
  ],
  { error: 'Le rôle doit être CLIENT ou TRANSITAIRE.' },
);

export type EntreeInscription = z.infer<typeof schemaInscription>;

export const schemaConnexion = z.object({
  telephone,
  motDePasse: z
    .string({ error: 'Le mot de passe est obligatoire.' })
    .min(1, 'Le mot de passe est obligatoire.'),
});

export type EntreeConnexion = z.infer<typeof schemaConnexion>;
