import { randomInt } from 'node:crypto';
import { ALPHABET_CODE_SUIVI, LONGUEUR_CODE_SUIVI } from '@colis-follow/shared';

/** Code de suivi aléatoire (générateur cryptographique, tirage uniforme dans l'alphabet). */
export function genererCodeSuivi(): string {
  let code = '';
  for (let i = 0; i < LONGUEUR_CODE_SUIVI; i++) {
    code += ALPHABET_CODE_SUIVI[randomInt(ALPHABET_CODE_SUIVI.length)];
  }
  return code;
}
