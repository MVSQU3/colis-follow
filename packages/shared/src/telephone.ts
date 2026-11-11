import { parsePhoneNumberFromString } from 'libphonenumber-js/max';

/** Pays utilisé quand le numéro est saisi sans indicatif (« 07 12 34 56 78 »). */
export const PAYS_PAR_DEFAUT = 'CI';

/**
 * Normalise un numéro saisi au format international E.164 (+2250712345678).
 * Renvoie null si le numéro n'est pas valide.
 */
export function normaliserTelephone(saisie: string): string | null {
  const numero = parsePhoneNumberFromString(saisie, PAYS_PAR_DEFAUT);
  if (!numero || !numero.isValid()) return null;
  return numero.number;
}
