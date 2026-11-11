import { describe, expect, it } from 'vitest';
import { estTransitionNormale, exigeConfirmation, STATUTS } from './statuts.js';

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

describe('exigeConfirmation', () => {
  it('n’exige pas de confirmation pour le statut suivant', () => {
    expect(exigeConfirmation('RECU_EN_CHINE', 'EXPEDIE')).toBe(false);
    expect(exigeConfirmation('PRET_A_RETIRER', 'LIVRE')).toBe(false);
  });

  it('exige une confirmation pour un saut en avant', () => {
    expect(exigeConfirmation('EXPEDIE', 'DEDOUANE')).toBe(true);
  });

  it('exige une confirmation pour un retour en arrière', () => {
    expect(exigeConfirmation('EN_TRANSIT', 'EXPEDIE')).toBe(true);
  });
});
