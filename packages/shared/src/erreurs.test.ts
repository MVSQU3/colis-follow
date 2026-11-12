import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { schemaInscription } from './auth.js';
import { erreursParChamp } from './erreurs.js';

describe('erreursParChamp', () => {
  it('garde le premier message de chaque champ, clé = chemin pointé', () => {
    const resultat = schemaInscription.safeParse({
      role: 'TRANSITAIRE',
      nom: '',
      telephone: 'abc',
      motDePasse: 'court',
    });
    expect(resultat.success).toBe(false);
    if (resultat.success) return;
    expect(erreursParChamp(resultat.error)).toEqual({
      nom: 'Le nom est obligatoire.',
      telephone: 'Numéro de téléphone invalide.',
      motDePasse: 'Le mot de passe doit contenir au moins 8 caractères.',
      nomEntreprise: 'Le nom de l’entreprise est obligatoire pour un transitaire.',
    });
  });

  it('range une erreur racine sous « _ » et les chemins imbriqués en notation pointée', () => {
    const racine = z.string().safeParse(1);
    expect(racine.success).toBe(false);
    if (!racine.success) expect(Object.keys(erreursParChamp(racine.error))).toEqual(['_']);

    const imbrique = z.object({ a: z.object({ b: z.string() }) }).safeParse({ a: { b: 1 } });
    expect(imbrique.success).toBe(false);
    if (!imbrique.success) expect(Object.keys(erreursParChamp(imbrique.error))).toEqual(['a.b']);
  });
});
