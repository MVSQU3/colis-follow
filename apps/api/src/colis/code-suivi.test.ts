import { describe, expect, it } from 'vitest';
import { ALPHABET_CODE_SUIVI, LONGUEUR_CODE_SUIVI } from '@colis-follow/shared';
import { genererCodeSuivi } from './code-suivi.js';

describe('génération du code de suivi', () => {
  it('produit un code de 10 caractères', () => {
    expect(LONGUEUR_CODE_SUIVI).toBe(10);
    expect(genererCodeSuivi()).toHaveLength(10);
  });

  it('n’utilise que les caractères de l’alphabet autorisé', () => {
    for (let i = 0; i < 200; i++) {
      for (const c of genererCodeSuivi()) expect(ALPHABET_CODE_SUIVI).toContain(c);
    }
  });

  it('n’utilise jamais de caractère ambigu (0 O 1 I L)', () => {
    for (let i = 0; i < 500; i++) expect(genererCodeSuivi()).not.toMatch(/[01OIL]/);
  });

  it('ne produit aucun doublon sur 1000 tirages', () => {
    const codes = new Set(Array.from({ length: 1000 }, () => genererCodeSuivi()));
    expect(codes.size).toBe(1000);
  });
});
