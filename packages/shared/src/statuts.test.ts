import { describe, expect, it } from 'vitest';
import { estTransitionNormale, STATUTS } from './statuts.js';

describe('statuts', () => {
  it('commence par « reçu en Chine » et finit par « livré »', () => {
    expect(STATUTS[0]).toBe('RECU_EN_CHINE');
    expect(STATUTS.at(-1)).toBe('LIVRE');
  });

  it('accepte le statut suivant comme transition normale', () => {
    expect(estTransitionNormale('EXPEDIE', 'EN_TRANSIT')).toBe(true);
  });

  it('refuse un saut ou un retour en arrière comme transition normale', () => {
    expect(estTransitionNormale('EXPEDIE', 'DEDOUANE')).toBe(false);
    expect(estTransitionNormale('EN_TRANSIT', 'EXPEDIE')).toBe(false);
  });
});
