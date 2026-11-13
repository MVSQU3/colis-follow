import type { FastifyInstance } from 'fastify';
import { schemaListeColisClient } from '@colis-follow/shared';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp, valider } from '../erreurs.js';
import { aujourdhuiUtc } from '../colis/format.js';
import { MESSAGE_COLIS_INTROUVABLE } from '../colis/routes.js';
import {
  historiqueColisClient,
  lireColisClient,
  listerColisClient,
  reportsColisClient,
} from './acces.js';
import { formaterColisClient, formaterReportClient } from './format.js';

const schemaParametresColis = z.object({ id: z.uuid() });

/**
 * Identifiant du colis demandé. Id invalide, colis inexistant, non rattaché ou rattaché à un
 * autre client : même 404.
 */
function idColis(parametres: unknown): string {
  const resultat = schemaParametresColis.safeParse(parametres);
  if (!resultat.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
  return resultat.data.id;
}

function trouve<T>(valeur: T | null): T {
  if (valeur === null) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
  return valeur;
}

/** Lecture des colis rattachés au client, dans l'espace client (rôle déjà contrôlé). */
export async function routesColisClient(
  app: FastifyInstance,
  { prisma }: { prisma: PrismaClient },
) {
  app.get('/colis', async (requete) => {
    const entree = valider(schemaListeColisClient, requete.query);
    // Le client vient du jeton : seuls ses colis rattachés sont listés et comptés.
    const { elements, total } = await listerColisClient(prisma, requete.user.sub, entree);
    const aujourdhui = aujourdhuiUtc();
    return {
      elements: elements.map((colis) => formaterColisClient(colis, aujourdhui)),
      total,
      page: entree.page,
      parPage: entree.parPage,
    };
  });

  app.get('/colis/:id', async (requete) => {
    const colis = trouve(await lireColisClient(prisma, requete.user.sub, idColis(requete.params)));
    return formaterColisClient(colis);
  });

  app.get('/colis/:id/historique', async (requete) => {
    return trouve(await historiqueColisClient(prisma, requete.user.sub, idColis(requete.params)));
  });

  app.get('/colis/:id/reports', async (requete) => {
    const reports = trouve(
      await reportsColisClient(prisma, requete.user.sub, idColis(requete.params)),
    );
    return reports.map(formaterReportClient);
  });
}
