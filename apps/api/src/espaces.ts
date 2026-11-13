import type { FastifyInstance } from 'fastify';
import type { Role } from '@colis-follow/shared';
import type { PrismaClient } from './generated/prisma/client.js';
import type { Config } from './config.js';
import { ErreurHttp } from './erreurs.js';
import { exigerRole, MESSAGE_NON_AUTHENTIFIE } from './auth/garde.js';
import { champsPublics } from './auth/utilisateur.js';
import { routesColisTransitaire } from './colis/routes.js';
import { routesRattachement } from './rattachement/routes.js';
import { routesColisClient } from './client/routes.js';

export interface OptionsEspace {
  prisma: PrismaClient;
  config: Config;
}

type Routes = (app: FastifyInstance, options: OptionsEspace) => Promise<void>;

/**
 * Espace réservé à un rôle : la garde s'applique à toutes les routes enregistrées
 * dans cet espace (y compris les futures), sans oubli possible route par route.
 */
function espace(role: Role, routes: Routes[] = []) {
  return async function (app: FastifyInstance, { prisma, config }: OptionsEspace) {
    app.addHook('onRequest', exigerRole(role));

    app.get('/moi', async (requete) => {
      const utilisateur = await prisma.user.findUnique({
        where: { id: requete.user.sub },
        select: champsPublics,
      });
      // Compte supprimé depuis l'émission du jeton.
      if (!utilisateur) throw new ErreurHttp(401, MESSAGE_NON_AUTHENTIFIE);
      return { utilisateur };
    });

    for (const enregistrer of routes) await app.register(enregistrer, { prisma, config });
  };
}

/** Routes de l'espace transitaire (préfixe /transitaire). */
export const espaceTransitaire = espace('TRANSITAIRE', [routesColisTransitaire]);
/** Routes de l'espace client (préfixe /client). */
export const espaceClient = espace('CLIENT', [routesRattachement, routesColisClient]);
