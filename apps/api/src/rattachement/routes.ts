import type { FastifyInstance } from 'fastify';
import { schemaRattachement, type ReponseColisEnAttente } from '@colis-follow/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Config } from '../config.js';
import { ErreurHttp, valider } from '../erreurs.js';
import { MESSAGE_NON_AUTHENTIFIE } from '../auth/garde.js';
import { formaterColisClient } from '../client/format.js';
import { compterEnAttente, rattacherParCode } from './acces.js';
import { effacerEchecs, enregistrerEchec, rendreTentative, reserverTentative } from './blocage.js';

/** Même message pour un code inconnu et un code déjà rattaché à un autre compte (ADR 0003). */
export const MESSAGE_CODE_REFUSE = 'Code invalide ou déjà utilisé.';

/** Routes du rattachement, enregistrées dans l'espace client (rôle déjà contrôlé). */
export async function routesRattachement(
  app: FastifyInstance,
  { prisma, config }: { prisma: PrismaClient; config: Config },
) {
  app.get('/colis/en-attente', async (requete): Promise<ReponseColisEnAttente> => {
    const nombre = await compterEnAttente(prisma, requete.user.sub);
    // Compte supprimé depuis l'émission du jeton.
    if (nombre === null) throw new ErreurHttp(401, MESSAGE_NON_AUTHENTIFIE);
    return { nombre };
  });

  // Limite par IP, en plus du blocage par compte.
  const limite = {
    config: {
      rateLimit: { max: config.RATTACHEMENT_LIMITE_PAR_MINUTE, timeWindow: '1 minute' },
    },
  };

  app.post('/colis/rattachement', limite, async (requete, reponse) => {
    // Un format invalide ne consomme pas d'essai : il ne révèle rien sur les codes existants.
    const { code } = valider(schemaRattachement, requete.body);
    const clientId = requete.user.sub;

    const tentative = await reserverTentative(prisma, clientId);
    const resultat = await rattacherParCode(prisma, clientId, code);
    if (resultat.type === 'refuse') {
      await enregistrerEchec(prisma, clientId, tentative);
      throw new ErreurHttp(404, MESSAGE_CODE_REFUSE);
    }

    if (resultat.type === 'cree') await effacerEchecs(prisma, clientId);
    else await rendreTentative(prisma, clientId);
    return reponse
      .status(resultat.type === 'cree' ? 201 : 200)
      .send(formaterColisClient(resultat.colis));
  });
}
