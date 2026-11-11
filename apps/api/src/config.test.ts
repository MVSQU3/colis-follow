import { describe, expect, it } from 'vitest';
import { lireConfig } from './config.js';

describe('configuration', () => {
  it('refuse de démarrer sans DATABASE_URL, avec un message explicite', () => {
    expect(() => lireConfig({})).toThrow(/DATABASE_URL/);
  });

  it('refuse une DATABASE_URL vide', () => {
    expect(() => lireConfig({ DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
  });

  it('accepte une DATABASE_URL présente', () => {
    const config = lireConfig({ DATABASE_URL: 'postgresql://u:p@localhost:5432/db' });
    expect(config.DATABASE_URL).toBe('postgresql://u:p@localhost:5432/db');
  });
});
