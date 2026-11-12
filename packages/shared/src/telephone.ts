import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { z } from 'zod';

/** Pays utilisé quand le numéro est saisi sans indicatif (« 07 12 34 56 78 »). */
export const PAYS_PAR_DEFAUT = 'CI';

/**
 * Normalise un numéro saisi au format international E.164 (+2250712345678).
 * Renvoie null si le numéro n'est pas valide.
 */
export function normaliserTelephone(saisie: string): string | null {
  // extract: false : la saisie entière doit être un numéro (pas de numéro noyé dans du texte).
  const numero = parsePhoneNumberFromString(saisie, {
    defaultCountry: PAYS_PAR_DEFAUT,
    extract: false,
  });
  if (!numero || !numero.isValid()) return null;
  return numero.number;
}

/** Champ zod de téléphone : obligatoire, normalisé au format international à la validation. */
export function champTelephone(messageObligatoire = 'Le téléphone est obligatoire.') {
  return z.string({ error: messageObligatoire }).transform((saisie, ctx) => {
    if (saisie.trim() === '') {
      ctx.addIssue({ code: 'custom', message: messageObligatoire });
      return z.NEVER;
    }
    const normalise = normaliserTelephone(saisie);
    if (!normalise) {
      ctx.addIssue({ code: 'custom', message: 'Numéro de téléphone invalide.' });
      return z.NEVER;
    }
    return normalise;
  });
}
