import type { FastifyInstance } from 'fastify';
import type { Role } from '@colis-follow/shared';
import type { PrismaClient } from './generated/prisma/client.js';
import { ErreurHttp } from './erreurs.js';
import { exigerRole, MESSAGE_NON_AUTHENTIFIE } from './auth/garde.js';
import { champsPublics } from './auth/utilisateur.js';

/**
 * Espace réservé à un rôle : la garde s'applique à toutes les routes enregistrées
 * dans cet espace (y compris les futures), sans oubli possible route par route.
 */
function espace(role: Role) {
  return async function (app: FastifyInstance, { prisma }: { prisma: PrismaClient }) {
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
  };
}

/** Routes de l'espace transitaire (préfixe /transitaire). */
export const espaceTransitaire = espace('TRANSITAIRE');
/** Routes de l'espace client (préfixe /client). */
export const espaceClient = espace('CLIENT');
