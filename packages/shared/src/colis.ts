import { z } from 'zod';
import { LONGUEUR_MAX_NOM } from './auth.js';
import { MODES, STATUTS } from './statuts.js';
import { champTelephone } from './telephone.js';

/** Alphabet du code de suivi : sans 0, O, 1, I ni L, qui se confondent à la lecture. */
export const ALPHABET_CODE_SUIVI = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** 31^10 ≈ 2^49 : au-delà des 40 bits exigés par l'ADR 0003. */
export const LONGUEUR_CODE_SUIVI = 10;

export const LONGUEUR_MAX_IDENTIFIANT_TRANSPORT = 100;

/** Navire (MMSI, IMO ou nom) ou numéro de vol, en texte libre. Vide ou absent → null. */
const identifiantTransport = z
  .string({ error: 'L’identifiant du navire ou du vol doit être un texte.' })
  .trim()
  .max(
    LONGUEUR_MAX_IDENTIFIANT_TRANSPORT,
    `L’identifiant du navire ou du vol doit contenir au plus ${LONGUEUR_MAX_IDENTIFIANT_TRANSPORT} caractères.`,
  )
  .nullable()
  .transform((valeur) => (valeur ? valeur : null));

const MESSAGE_DATE_PREVUE = 'La date prévue est obligatoire, au format AAAA-MM-JJ.';

/** Date calendaire « AAAA-MM-JJ » réellement existante (refuse le 30 février). */
const datePrevue = z
  .string({ error: MESSAGE_DATE_PREVUE })
  .regex(/^\d{4}-\d{2}-\d{2}$/, MESSAGE_DATE_PREVUE)
  .refine((saisie) => {
    const date = new Date(`${saisie}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === saisie;
  }, 'La date prévue n’existe pas.');

export const schemaCreationColis = z.object({
  nomClient: z
    .string({ error: 'Le nom du client est obligatoire.' })
    .trim()
    .min(1, 'Le nom du client est obligatoire.')
    .max(
      LONGUEUR_MAX_NOM,
      `Le nom du client doit contenir au plus ${LONGUEUR_MAX_NOM} caractères.`,
    ),
  telephoneClient: champTelephone('Le téléphone du client est obligatoire.'),
  mode: z.enum(MODES, { error: 'Le mode doit être AERIEN ou MARITIME.' }),
  identifiantTransport: identifiantTransport.optional().transform((valeur) => valeur ?? null),
  datePrevue,
});

export type EntreeCreationColis = z.infer<typeof schemaCreationColis>;

/** Corps de la modification de l'identifiant : le champ est obligatoire (null pour l'effacer). */
export const schemaModificationIdentifiant = z.object({
  identifiantTransport: z
    .union([identifiantTransport, z.undefined()], {
      error: 'L’identifiant du navire ou du vol doit être un texte.',
    })
    .refine(
      (valeur) => valeur !== undefined,
      'L’identifiant du navire ou du vol est obligatoire (null pour l’effacer).',
    )
    .transform((valeur) => valeur ?? null),
});

export type EntreeModificationIdentifiant = z.infer<typeof schemaModificationIdentifiant>;

/** Changement de statut : `confirmation` est requise pour sauter un statut ou revenir en arrière. */
export const schemaChangementStatut = z.object({
  statut: z.enum(STATUTS, {
    error: 'Le statut est obligatoire et doit faire partie de la chaîne.',
  }),
  confirmation: z
    .boolean({ error: 'La confirmation doit valoir true ou false.' })
    .optional()
    .default(false),
});

export type EntreeChangementStatut = z.infer<typeof schemaChangementStatut>;

export const LONGUEUR_MAX_RAISON_REPORT = 500;

const MESSAGE_RAISON_REPORT = 'La raison du report est obligatoire.';

/** Report (ou avance) de la date prévue courante : la raison est obligatoire. */
export const schemaReportDate = z.object({
  nouvelleDate: datePrevue,
  raison: z
    .string({ error: MESSAGE_RAISON_REPORT })
    .trim()
    .min(1, MESSAGE_RAISON_REPORT)
    .max(
      LONGUEUR_MAX_RAISON_REPORT,
      `La raison du report doit contenir au plus ${LONGUEUR_MAX_RAISON_REPORT} caractères.`,
    ),
});

export type EntreeReportDate = z.infer<typeof schemaReportDate>;

export const PAR_PAGE_DEFAUT = 20;
export const PAR_PAGE_MAX = 100;
/** Borne la page demandée : au-delà, le décalage SQL deviendrait démesuré. */
export const PAGE_MAX = 10_000;
export const LONGUEUR_MAX_RECHERCHE = 100;

/** Paramètres de la liste des colis (query string : page et parPage arrivent en texte). */
export const schemaListeColis = z.object({
  statut: z.enum(STATUTS, { error: 'Le statut doit faire partie de la chaîne.' }).optional(),
  mode: z.enum(MODES, { error: 'Le mode doit être AERIEN ou MARITIME.' }).optional(),
  q: z
    .string({ error: 'La recherche doit être un texte.' })
    .trim()
    .max(
      LONGUEUR_MAX_RECHERCHE,
      `La recherche doit contenir au plus ${LONGUEUR_MAX_RECHERCHE} caractères.`,
    )
    .optional()
    .transform((valeur) => (valeur ? valeur : undefined)),
  page: z.coerce
    .number({ error: 'La page doit être un entier positif.' })
    .int('La page doit être un entier positif.')
    .min(1, 'La page doit être un entier positif.')
    .max(PAGE_MAX, `La page doit être au plus ${PAGE_MAX}.`)
    .default(1),
  parPage: z.coerce
    .number({ error: `Le nombre par page doit être un entier entre 1 et ${PAR_PAGE_MAX}.` })
    .int(`Le nombre par page doit être un entier entre 1 et ${PAR_PAGE_MAX}.`)
    .min(1, `Le nombre par page doit être un entier entre 1 et ${PAR_PAGE_MAX}.`)
    .max(PAR_PAGE_MAX, `Le nombre par page doit être un entier entre 1 et ${PAR_PAGE_MAX}.`)
    .default(PAR_PAGE_DEFAUT),
});

export type EntreeListeColis = z.infer<typeof schemaListeColis>;

/** Liste des colis du client : pagination seulement. */
export const schemaListeColisClient = schemaListeColis.pick({ page: true, parPage: true });

export type EntreeListeColisClient = z.infer<typeof schemaListeColisClient>;

/** Code saisi par le client : sans espaces (bords et intérieur), en majuscules. */
export function normaliserCodeSuivi(saisie: string): string {
  return saisie.replace(/\s+/g, '').toUpperCase();
}

const MESSAGE_CODE_INVALIDE = `Le code de suivi doit contenir ${LONGUEUR_CODE_SUIVI} caractères (lettres et chiffres).`;
const REGEX_CODE_SUIVI = new RegExp(`^[${ALPHABET_CODE_SUIVI}]{${LONGUEUR_CODE_SUIVI}}$`);

/** Rattachement d'un colis par son code de suivi (ADR 0003) : casse et espaces ignorés. */
export const schemaRattachement = z.object({
  code: z
    .string({ error: MESSAGE_CODE_INVALIDE })
    .transform(normaliserCodeSuivi)
    .pipe(z.string().regex(REGEX_CODE_SUIVI, MESSAGE_CODE_INVALIDE)),
});

export type EntreeRattachement = z.infer<typeof schemaRattachement>;
