import { describe, expect, it } from 'vitest';
import { champTelephone, normaliserTelephone } from './telephone.js';

describe('normalisation des numéros de téléphone', () => {
  it.each([['07 12 34 56 78'], ['+225 0712345678'], ['0712345678'], ['+225 07 12 34 56 78']])(
    '« %s » devient +2250712345678 (Côte d’Ivoire par défaut)',
    (saisie) => {
      expect(normaliserTelephone(saisie)).toBe('+2250712345678');
    },
  );

  it('accepte un numéro étranger valide au format international', () => {
    expect(normaliserTelephone('+33 6 12 34 56 78')).toBe('+33612345678');
  });

  it.each([['123'], ['abc'], [''], ['07 12 34']])('refuse « %s » (null)', (saisie) => {
    expect(normaliserTelephone(saisie)).toBeNull();
  });
});

describe('saisie entourée de texte', () => {
  it('refuse un numéro noyé dans du texte', () => {
    expect(normaliserTelephone('abc 0712345678 xyz')).toBeNull();
  });
});

describe('champTelephone', () => {
  it.each([[''], ['   ']])('« %s » donne le message « obligatoire », pas « invalide »', (saisie) => {
    const r = champTelephone('Le téléphone du client est obligatoire.').safeParse(saisie);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toBe('Le téléphone du client est obligatoire.');
  });

  it('un numéro invalide donne « Numéro de téléphone invalide. »', () => {
    const r = champTelephone().safeParse('123');
    expect(r.error?.issues[0]?.message).toBe('Numéro de téléphone invalide.');
  });
});
