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

describe('configuration de la limite de débit', () => {
  it('par défaut : 10 requêtes par minute, aucun proxy de confiance', () => {
    const config = lireConfig({ DATABASE_URL: DB, JWT_SECRET: SECRET });
    expect(config.AUTH_LIMITE_PAR_MINUTE).toBe(10);
    expect(config.TRUST_PROXY).toBe(false);
  });

  it('lit TRUST_PROXY comme une liste d’IP/CIDR et la limite comme un entier', () => {
    const config = lireConfig({
      DATABASE_URL: DB,
      JWT_SECRET: SECRET,
      TRUST_PROXY: '172.18.0.0/16, 10.0.0.2,loopback',
      AUTH_LIMITE_PAR_MINUTE: '20',
    });
    expect(config.TRUST_PROXY).toEqual(['172.18.0.0/16', '10.0.0.2', 'loopback']);
    expect(config.AUTH_LIMITE_PAR_MINUTE).toBe(20);
  });

  it('TRUST_PROXY vide : aucun proxy de confiance', () => {
    const config = lireConfig({ DATABASE_URL: DB, JWT_SECRET: SECRET, TRUST_PROXY: '' });
    expect(config.TRUST_PROXY).toBe(false);
  });

  it('refuse des valeurs invalides', () => {
    const base = { DATABASE_URL: DB, JWT_SECRET: SECRET };
    expect(() => lireConfig({ ...base, TRUST_PROXY: 'true' })).toThrow(/TRUST_PROXY/);
    // Un nombre de sauts ne vérifie pas qui se connecte : refusé.
    expect(() => lireConfig({ ...base, TRUST_PROXY: '1' })).toThrow(/TRUST_PROXY/);
    expect(() => lireConfig({ ...base, TRUST_PROXY: '10.0.0.0/33' })).toThrow(/TRUST_PROXY/);
    expect(() => lireConfig({ ...base, AUTH_LIMITE_PAR_MINUTE: '0' })).toThrow(
      /AUTH_LIMITE_PAR_MINUTE/,
    );
  });
});

describe('configuration de la limite de débit du rattachement', () => {
  const base = { DATABASE_URL: DB, JWT_SECRET: SECRET };

  it('par défaut : 10 tentatives par minute et par IP', () => {
    expect(lireConfig(base).RATTACHEMENT_LIMITE_PAR_MINUTE).toBe(10);
  });

  it('lit la valeur fournie comme un entier', () => {
    const config = lireConfig({ ...base, RATTACHEMENT_LIMITE_PAR_MINUTE: '25' });
    expect(config.RATTACHEMENT_LIMITE_PAR_MINUTE).toBe(25);
  });

  it('refuse une valeur qui n’est pas faite de chiffres', () => {
    expect(() => lireConfig({ ...base, RATTACHEMENT_LIMITE_PAR_MINUTE: 'abc' })).toThrow(
      /RATTACHEMENT_LIMITE_PAR_MINUTE/,
    );
    expect(() => lireConfig({ ...base, RATTACHEMENT_LIMITE_PAR_MINUTE: '-5' })).toThrow(
      /RATTACHEMENT_LIMITE_PAR_MINUTE/,
    );
  });

  it('refuse zéro', () => {
    expect(() => lireConfig({ ...base, RATTACHEMENT_LIMITE_PAR_MINUTE: '0' })).toThrow(
      /RATTACHEMENT_LIMITE_PAR_MINUTE/,
    );
  });
});
