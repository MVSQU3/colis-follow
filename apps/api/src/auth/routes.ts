import type { FastifyInstance } from 'fastify';
import { schemaConnexion, schemaInscription } from '@colis-follow/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp, valider } from '../erreurs.js';
import { emettreJetons } from './jetons.js';
import {
  hacherMotDePasse,
  preparerVerificationFactice,
  verificationFactice,
  verifierMotDePasse,
} from './mot-de-passe.js';

export const MESSAGE_NUMERO_UTILISE = 'Ce numéro de téléphone est déjà utilisé.';
export const MESSAGE_CONNEXION_ECHOUEE = 'Téléphone ou mot de passe incorrect.';

/** Champs exposés au client : jamais l'empreinte du mot de passe. */
const champsPublics = {
  id: true,
  nom: true,
  telephone: true,
  role: true,
  nomEntreprise: true,
} as const;

function estViolationUnicite(erreur: unknown): boolean {
  return (
    typeof erreur === 'object' && erreur !== null && 'code' in erreur && erreur.code === 'P2002'
  );
}

export async function routesAuth(
  app: FastifyInstance,
  { prisma }: { prisma: PrismaClient },
): Promise<void> {
  await preparerVerificationFactice();

  app.post('/auth/inscription', async (requete, reponse) => {
    const entree = valider(schemaInscription, requete.body);
    const motDePasseHash = await hacherMotDePasse(entree.motDePasse);

    // Compte et jeton de renouvellement dans une seule transaction : pas de compte sans session.
    const resultat = await prisma
      .$transaction(async (tx) => {
        const utilisateur = await tx.user.create({
          data: {
            role: entree.role,
            nom: entree.nom,
            telephone: entree.telephone,
            motDePasseHash,
            nomEntreprise: entree.role === 'TRANSITAIRE' ? entree.nomEntreprise : null,
          },
          select: champsPublics,
        });
        return { utilisateur, ...(await emettreJetons(app, tx, utilisateur)) };
      })
      .catch((erreur: unknown) => {
        if (estViolationUnicite(erreur)) throw new ErreurHttp(409, MESSAGE_NUMERO_UTILISE);
        throw erreur;
      });

    return reponse.status(201).send(resultat);
  });

  app.post('/auth/connexion', async (requete) => {
    const entree = valider(schemaConnexion, requete.body);
    const trouve = await prisma.user.findUnique({
      where: { telephone: entree.telephone },
      select: { ...champsPublics, motDePasseHash: true },
    });

    // Même réponse (et même coût) que le numéro existe ou non.
    if (!trouve) {
      await verificationFactice(entree.motDePasse);
      throw new ErreurHttp(401, MESSAGE_CONNEXION_ECHOUEE);
    }
    const { motDePasseHash, ...utilisateur } = trouve;
    if (!(await verifierMotDePasse(motDePasseHash, entree.motDePasse))) {
      throw new ErreurHttp(401, MESSAGE_CONNEXION_ECHOUEE);
    }

    const jetons = await emettreJetons(app, prisma, utilisateur);
    return { utilisateur, ...jetons };
  });
}
