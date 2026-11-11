import type { FastifyInstance } from 'fastify';
import { schemaCreationColis, schemaModificationIdentifiant } from '@colis-follow/shared';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp, valider } from '../erreurs.js';
import { creerColis, modifierIdentifiantTransport } from './acces.js';

export const MESSAGE_DATE_PASSEE = 'La date prévue ne peut pas être dans le passé.';
export const MESSAGE_COLIS_INTROUVABLE = 'Colis introuvable.';
export const MESSAGE_COLIS_LIVRE = 'Ce colis est livré : il n’est plus modifiable.';

const schemaParametresColis = z.object({ id: z.uuid() });

/** Jour courant en UTC (« AAAA-MM-JJ ») : référence pour refuser une date prévue passée. */
function aujourdhuiUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Dates @db.Date renvoyées au format « AAAA-MM-JJ ». */
function formaterColis<C extends { datePrevueInitiale: Date; datePrevueCourante: Date }>(
  colis: C,
) {
  return {
    ...colis,
    datePrevueInitiale: colis.datePrevueInitiale.toISOString().slice(0, 10),
    datePrevueCourante: colis.datePrevueCourante.toISOString().slice(0, 10),
  };
}

/** Routes colis du transitaire, enregistrées dans l'espace transitaire (rôle déjà contrôlé). */
export async function routesColisTransitaire(
  app: FastifyInstance,
  { prisma }: { prisma: PrismaClient },
) {
  app.post('/colis', async (requete, reponse) => {
    const entree = valider(schemaCreationColis, requete.body);
    if (entree.datePrevue < aujourdhuiUtc()) {
      throw new ErreurHttp(400, MESSAGE_DATE_PASSEE, { datePrevue: MESSAGE_DATE_PASSEE });
    }
    // Le propriétaire vient toujours du jeton, jamais du corps.
    const colis = await creerColis(prisma, requete.user.sub, entree);
    return reponse.status(201).send(formaterColis(colis));
  });

  app.patch('/colis/:id', async (requete) => {
    const parametres = schemaParametresColis.safeParse(requete.params);
    if (!parametres.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    const { identifiantTransport } = valider(schemaModificationIdentifiant, requete.body);

    const resultat = await modifierIdentifiantTransport(
      prisma,
      requete.user.sub,
      parametres.data.id,
      identifiantTransport,
    );
    // Colis d'un autre transitaire et colis inexistant : même réponse.
    if (resultat.type === 'introuvable') throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    if (resultat.type === 'livre') throw new ErreurHttp(409, MESSAGE_COLIS_LIVRE);
    return formaterColis(resultat.colis);
  });
}
