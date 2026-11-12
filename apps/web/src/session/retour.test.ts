import { describe, expect, it } from 'vitest';
import { cheminRetour } from './retour';

const avec = (retour: string) => `?retour=${encodeURIComponent(retour)}`;

describe('cheminRetour', () => {
  it('garde un chemin interne avec sa requête', () => {
    expect(cheminRetour(avec('/colis?q=a'))).toBe('/colis?q=a');
  });

  it.each([
    '',
    '?retour=',
    avec('https://exemple.com'),
    avec('//exemple.com'),
    avec('/\\exemple.com'),
    avec('colis'),
  ])('revient à l’accueil pour %s', (search) => {
    expect(cheminRetour(search)).toBe('/');
  });
});
