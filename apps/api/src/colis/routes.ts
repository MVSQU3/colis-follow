import type { FastifyInstance } from 'fastify';
import {
  estDatePassee,
  jourUtc,
  MESSAGE_DATE_PASSEE,
  schemaChangementStatut,
  schemaCreationColis,
  schemaListeColis,
  schemaModificationIdentifiant,
  schemaReportDate,
} from '@colis-follow/shared';
import { z } from 'zod';
import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp, valider } from '../erreurs.js';
import { aujourdhuiUtc, formaterColis } from './format.js';
import {
  changerStatut,
  creerColis,
  historiqueColis,
  lireColis,
  listerColis,
  modifierIdentifiantTransport,
  reporterDate,
  reportsColis,
} from './acces.js';

export { MESSAGE_DATE_PASSEE };
export const MESSAGE_COLIS_INTROUVABLE = 'Colis introuvable.';
export const MESSAGE_COLIS_LIVRE = 'Ce colis est livré : il n’est plus modifiable.';
export const MESSAGE_STATUT_IDENTIQUE = 'Le colis est déjà à ce statut.';
export const MESSAGE_CONFIRMATION_REQUISE =
  'Ce changement saute un statut ou revient en arrière : confirmez-le explicitement.';
export const MESSAGE_STATUT_CONCURRENT =
  'Le statut du colis a changé entre-temps : rechargez-le puis réessayez.';
export const MESSAGE_DATE_IDENTIQUE = 'La nouvelle date est identique à la date prévue actuelle.';
export const MESSAGE_DATE_CONCURRENTE =
  'La date prévue du colis a changé entre-temps : rechargez-le puis réessayez.';

const schemaParametresColis = z.object({ id: z.uuid() });

/** Routes colis du transitaire, enregistrées dans l'espace transitaire (rôle déjà contrôlé). */
export async function routesColisTransitaire(
  app: FastifyInstance,
  { prisma }: { prisma: PrismaClient },
) {
  app.get('/colis', async (requete) => {
    const entree = valider(schemaListeColis, requete.query);
    // Le propriétaire vient du jeton : seuls ses colis sont listés et comptés.
    const { elements, total } = await listerColis(prisma, requete.user.sub, entree);
    const aujourdhui = aujourdhuiUtc();
    return {
      elements: elements.map((colis) => formaterColis(colis, aujourdhui)),
      total,
      page: entree.page,
      parPage: entree.parPage,
    };
  });

  app.get('/colis/:id', async (requete) => {
    const parametres = schemaParametresColis.safeParse(requete.params);
    if (!parametres.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    const colis = await lireColis(prisma, requete.user.sub, parametres.data.id);
    // Colis d'un autre transitaire et colis inexistant : même réponse.
    if (!colis) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    return formaterColis(colis);
  });

  app.post('/colis', async (requete, reponse) => {
    const entree = valider(schemaCreationColis, requete.body);
    if (estDatePassee(entree.datePrevue)) {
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

  app.post('/colis/:id/statut', async (requete) => {
    const parametres = schemaParametresColis.safeParse(requete.params);
    if (!parametres.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    const { statut, confirmation } = valider(schemaChangementStatut, requete.body);

    const resultat = await changerStatut(
      prisma,
      requete.user.sub,
      parametres.data.id,
      statut,
      confirmation,
    );
    switch (resultat.type) {
      case 'introuvable':
        throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
      case 'livre':
        throw new ErreurHttp(409, MESSAGE_COLIS_LIVRE);
      case 'identique':
        throw new ErreurHttp(400, MESSAGE_STATUT_IDENTIQUE, { statut: MESSAGE_STATUT_IDENTIQUE });
      case 'confirmation':
        // champs.confirmation : le client reconnaît ce cas et demande la confirmation.
        throw new ErreurHttp(409, MESSAGE_CONFIRMATION_REQUISE, {
          confirmation: MESSAGE_CONFIRMATION_REQUISE,
        });
      case 'conflit':
        throw new ErreurHttp(409, MESSAGE_STATUT_CONCURRENT);
      case 'ok':
        return formaterColis(resultat.colis);
    }
  });

  app.post('/colis/:id/report', async (requete) => {
    const parametres = schemaParametresColis.safeParse(requete.params);
    if (!parametres.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    const { nouvelleDate, raison } = valider(schemaReportDate, requete.body);
    if (estDatePassee(nouvelleDate)) {
      throw new ErreurHttp(400, MESSAGE_DATE_PASSEE, { nouvelleDate: MESSAGE_DATE_PASSEE });
    }

    const resultat = await reporterDate(
      prisma,
      requete.user.sub,
      parametres.data.id,
      nouvelleDate,
      raison,
    );
    switch (resultat.type) {
      case 'introuvable':
        throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
      case 'livre':
        throw new ErreurHttp(409, MESSAGE_COLIS_LIVRE);
      case 'identique':
        throw new ErreurHttp(400, MESSAGE_DATE_IDENTIQUE, { nouvelleDate: MESSAGE_DATE_IDENTIQUE });
      case 'conflit':
        throw new ErreurHttp(409, MESSAGE_DATE_CONCURRENTE);
      case 'ok':
        return formaterColis(resultat.colis);
    }
  });

  app.get('/colis/:id/historique', async (requete) => {
    const parametres = schemaParametresColis.safeParse(requete.params);
    if (!parametres.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    const historique = await historiqueColis(prisma, requete.user.sub, parametres.data.id);
    if (!historique) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    return historique;
  });

  app.get('/colis/:id/reports', async (requete) => {
    const parametres = schemaParametresColis.safeParse(requete.params);
    if (!parametres.success) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    const reports = await reportsColis(prisma, requete.user.sub, parametres.data.id);
    if (!reports) throw new ErreurHttp(404, MESSAGE_COLIS_INTROUVABLE);
    return reports.map((report) => ({
      ...report,
      ancienneDate: jourUtc(report.ancienneDate),
      nouvelleDate: jourUtc(report.nouvelleDate),
    }));
  });
}
