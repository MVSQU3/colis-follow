import { urlBaseDeTest } from './base-de-test.js';

// Avant tout import du client Prisma : les tests n'utilisent que la base de test.
process.env.DATABASE_URL = urlBaseDeTest();
process.env.JWT_SECRET = 'secret-de-test-integration-32-caracteres-minimum';
// Limite par IP relevée : toutes les requêtes des tests viennent de 127.0.0.1.
// Le test dédié (test/limite-debit.integration.test.ts) fixe sa propre limite.
// Imposée (pas `??=`) : la valeur du .env de développement, déjà chargé, ne doit pas s'appliquer.
process.env.AUTH_LIMITE_PAR_MINUTE = '100000';
// Idem pour la limite par IP du rattachement (test/limite-debit-rattachement.integration.test.ts).
process.env.RATTACHEMENT_LIMITE_PAR_MINUTE = '100000';
