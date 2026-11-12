import { describe, expect, it } from 'vitest';
import { LIBELLES_MODE, LIBELLES_STATUT, STATUTS, statutSuivant } from './index.js';

describe('libellés français', () => {
  it('donne un libellé lisible à chaque statut', () => {
    expect(LIBELLES_STATUT).toEqual({
      RECU_EN_CHINE: 'Reçu en Chine',
      EXPEDIE: 'Expédié',
      EN_TRANSIT: 'En transit',
      ARRIVE_PORT_AEROPORT: 'Arrivé au port/aéroport',
      DEDOUANE: 'Dédouané',
      PRET_A_RETIRER: 'Prêt à retirer',
      LIVRE: 'Livré',
    });
  });

  it('donne un libellé à chaque mode', () => {
    expect(LIBELLES_MODE).toEqual({ AERIEN: 'Aérien', MARITIME: 'Maritime' });
  });
});

describe('statutSuivant', () => {
  it('renvoie le statut immédiatement suivant dans la chaîne', () => {
    expect(statutSuivant('RECU_EN_CHINE')).toBe('EXPEDIE');
    expect(statutSuivant('PRET_A_RETIRER')).toBe('LIVRE');
  });

  it('renvoie null pour un colis livré', () => {
    expect(statutSuivant('LIVRE')).toBeNull();
  });

  it('parcourt toute la chaîne sans trou', () => {
    for (let i = 0; i < STATUTS.length - 1; i++) {
      expect(statutSuivant(STATUTS[i]!)).toBe(STATUTS[i + 1]);
    }
  });
});
