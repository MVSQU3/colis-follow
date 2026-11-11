import Fastify, { type FastifyInstance } from 'fastify';
import fastifyJwt from '@fastify/jwt';
import { lireConfig } from './config.js';
import { enregistrerGestionErreurs } from './erreurs.js';

export function buildApp(): FastifyInstance {
  const config = lireConfig();
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test' });

  enregistrerGestionErreurs(app);
  app.register(fastifyJwt, { secret: config.JWT_SECRET });

  app.get('/health', async () => ({ status: 'ok' }));

  // Le client Prisma est chargé au démarrage de l'app, pas à l'import de ce module.
  app.register(async (instance) => {
    const [{ prisma }, { routesAuth }] = await Promise.all([
      import('./db/client.js'),
      import('./auth/routes.js'),
    ]);
    await instance.register(routesAuth, { prisma });
  });

  return app;
}
