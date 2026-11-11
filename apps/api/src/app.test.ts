import { beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from './app.js';

beforeAll(() => {
  process.env.DATABASE_URL ??= 'postgresql://u:p@localhost:5432/db';
  process.env.JWT_SECRET ??= 'secret-de-test-unitaire-32-caracteres-minimum';
});

describe('GET /health', () => {
  it('répond 200 avec un statut ok', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    await app.close();
  });
});
