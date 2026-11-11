import { describe, expect, it } from 'vitest';
import { lireConfig } from './config.js';

const SECRET = 'a'.repeat(32);
const DB = 'postgresql://u:p@localhost:5432/db';

describe('configuration', () => {
  it('refuse de démarrer sans DATABASE_URL, avec un message explicite', () => {
    expect(() => lireConfig({ JWT_SECRET: SECRET })).toThrow(/DATABASE_URL/);
  });

  it('refuse une DATABASE_URL vide', () => {
    expect(() => lireConfig({ DATABASE_URL: '', JWT_SECRET: SECRET })).toThrow(/DATABASE_URL/);
  });

  it('accepte une DATABASE_URL présente', () => {
    const config = lireConfig({ DATABASE_URL: DB, JWT_SECRET: SECRET });
    expect(config.DATABASE_URL).toBe(DB);
  });

  it('refuse de démarrer sans JWT_SECRET', () => {
    expect(() => lireConfig({ DATABASE_URL: DB })).toThrow(/JWT_SECRET/);
  });

  it('refuse un JWT_SECRET de 31 caractères', () => {
    expect(() => lireConfig({ DATABASE_URL: DB, JWT_SECRET: 'a'.repeat(31) })).toThrow(
      /JWT_SECRET/,
    );
  });

  it('accepte un JWT_SECRET de 32 caractères et l’expose', () => {
    const config = lireConfig({ DATABASE_URL: DB, JWT_SECRET: SECRET });
    expect(config.JWT_SECRET).toBe(SECRET);
  });
});
