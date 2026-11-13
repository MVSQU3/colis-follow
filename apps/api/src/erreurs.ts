import type { FastifyError, FastifyInstance } from 'fastify';
import { erreursParChamp } from '@colis-follow/shared';
import type { z } from 'zod';

/** Erreur métier renvoyée telle quelle au client : { message, champs? }, avec d'éventuels en-têtes. */
export class ErreurHttp extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly champs?: Record<string, string>,
    readonly entetes?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ErreurHttp';
  }
}

/** Valide une entrée avec un schéma zod de packages/shared ; lève une ErreurHttp 400 sinon. */
export function valider<S extends z.ZodType>(schema: S, entree: unknown): z.output<S> {
  const resultat = schema.safeParse(entree);
  if (resultat.success) return resultat.data;
  const champs = erreursParChamp(resultat.error);
  const premier = resultat.error.issues[0]?.message ?? 'Données invalides.';
  throw new ErreurHttp(400, premier, champs);
}

/** Format d'erreur unique de l'API : { message } (et champs pour une validation). */
export function enregistrerGestionErreurs(app: FastifyInstance): void {
  app.setErrorHandler((erreur: FastifyError | ErreurHttp, requete, reponse) => {
    if (erreur instanceof ErreurHttp) {
      const corps = erreur.champs
        ? { message: erreur.message, champs: erreur.champs }
        : { message: erreur.message };
      if (erreur.entetes) reponse.headers(erreur.entetes);
      return reponse.status(erreur.statusCode).send(corps);
    }
    const statut = erreur.statusCode ?? 500;
    if (statut >= 500) {
      requete.log.error(erreur);
      return reponse.status(500).send({ message: 'Erreur interne du serveur.' });
    }
    return reponse.status(statut).send({ message: 'Requête invalide.' });
  });

  app.setNotFoundHandler((_requete, reponse) => {
    reponse.status(404).send({ message: 'Ressource introuvable.' });
  });
}
