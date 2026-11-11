import { urlBaseDeTest } from './base-de-test.js';

// Avant tout import du client Prisma : les tests n'utilisent que la base de test.
process.env.DATABASE_URL = urlBaseDeTest();
process.env.JWT_SECRET ??= 'secret-de-test-integration-32-caracteres-minimum';
