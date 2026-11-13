import Fastify, { type FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyJwt from '@fastify/jwt';
import fastifyRateLimit from '@fastify/rate-limit';
import { lireConfig } from './config.js';
import { enregistrerGestionErreurs, ErreurHttp } from './erreurs.js';

export const MESSAGE_TROP_DE_REQUETES = 'Trop de requêtes. Réessayez dans une minute.';

export function buildApp(): FastifyInstance {
  const config = lireConfig();
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
    // Derrière Caddy : l'IP du client (limite de débit) vient de X-Forwarded-For.
    // Liste d'IP/CIDR : Fastify vérifie que la connexion vient bien d'un proxy de confiance
    // avant de lire X-Forwarded-For (jamais un nombre de sauts, falsifiable).
    trustProxy: config.TRUST_PROXY,
  });

  enregistrerGestionErreurs(app);
  app.register(fastifyCookie);
  // Limite par IP, activée route par route (config.rateLimit) : routes /auth/* et rattachement.
  app.register(fastifyRateLimit, {
    global: false,
    errorResponseBuilder: () => new ErreurHttp(429, MESSAGE_TROP_DE_REQUETES),
  });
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
    await instance.register(routesAuth, {
      prisma,
      limiteParMinute: config.AUTH_LIMITE_PAR_MINUTE,
    });
    // Chaque espace applique sa garde de rôle à toutes ses routes (401 / 403).
    await instance.register(espaceTransitaire, { prefix: '/transitaire', prisma, config });
    await instance.register(espaceClient, { prefix: '/client', prisma, config });
  });

  return app;
}
