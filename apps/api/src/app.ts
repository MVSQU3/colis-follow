import Fastify, { type FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import { lireConfig } from './config.js';
import { enregistrerGestionErreurs } from './erreurs.js';

export function buildApp(): FastifyInstance {
  const config = lireConfig();
  const app = Fastify({ logger: process.env.NODE_ENV !== 'test' });

  enregistrerGestionErreurs(app);
  app.register(fastifyCookie);
  app.register(fastifyJwt, {
    secret: config.JWT_SECRET,
    sign: { algorithm: 'HS256' },
    verify: { algorithms: ['HS256'] },
  });

  app.get('/health', async () => ({ status: 'ok' }));

  // Le client Prisma est chargé au démarrage de l'app, pas à l'import de ce module.
  app.register(async (instance) => {
    const [{ prisma, fermerPrisma }, { routesAuth }, { espaceClient, espaceTransitaire }] =
      await Promise.all([
        import('./db/client.js'),
        import('./auth/routes.js'),
        import('./espaces.js'),
      ]);
    instance.addHook('onClose', fermerPrisma);
    await instance.register(routesAuth, { prisma });
    // Chaque espace applique sa garde de rôle à toutes ses routes (401 / 403).
    await instance.register(espaceTransitaire, { prefix: '/transitaire', prisma });
    await instance.register(espaceClient, { prefix: '/client', prisma });
  });

  return app;
}
