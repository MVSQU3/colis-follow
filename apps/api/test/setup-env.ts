import { urlBaseDeTest } from './base-de-test.js';

// Avant tout import du client Prisma : les tests n'utilisent que la base de test.
process.env.DATABASE_URL = urlBaseDeTest();
