import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  schemaConnexion,
  schemaInscription,
  schemaJetonRenouvellement,
} from '@colis-follow/shared';
import type { PrismaClient } from '../generated/prisma/client.js';
import { ErreurHttp, valider } from '../erreurs.js';
import { effacerEchecs, enregistrerEchec, reserverTentative } from './blocage.js';
import {
  DUREE_JETON_RENOUVELLEMENT_MS,
  emettreJetons,
  renouvelerJetons,
  revoquerJeton,
  type Jetons,
} from './jetons.js';
import {
  hacherMotDePasse,
  preparerVerificationFactice,
  verificationFactice,
  verifierMotDePasse,
} from './mot-de-passe.js';
import { champsPublics } from './utilisateur.js';

export const MESSAGE_NUMERO_UTILISE = 'Ce numéro de téléphone est déjà utilisé.';
export const MESSAGE_CONNEXION_ECHOUEE = 'Téléphone ou mot de passe incorrect.';
export const MESSAGE_SESSION_INVALIDE = 'Session expirée ou invalide. Reconnectez-vous.';

/*
 * Web (en-tête `X-Client: web`) : le jeton de renouvellement voyage dans un cookie httpOnly,
 * jamais dans le corps (inaccessible au JavaScript). L'en-tête personnalisé impose un preflight
 * CORS, ce qui, avec SameSite=Strict, protège ces routes du CSRF. Le cookie n'est lu que
 * lorsque cet en-tête est présent. Mobile : jeton dans le corps (stocké dans SecureStore).
 */
const COOKIE_RENOUVELLEMENT = 'jetonRenouvellement';
const OPTIONS_COOKIE = {
  httpOnly: true,
  sameSite: 'strict',
  path: '/auth',
  secure: process.env.NODE_ENV === 'production',
} as const;

function estWeb(requete: FastifyRequest): boolean {
  return requete.headers['x-client'] === 'web';
}

/** Place les jetons dans la réponse selon le client (cookie web ou corps mobile). */
function repondreAvecJetons<T extends Jetons>(
  requete: FastifyRequest,
  reponse: FastifyReply,
  resultat: T,
): T | Omit<T, 'jetonRenouvellement'> {
  if (!estWeb(requete)) return resultat;
  const { jetonRenouvellement, ...sansJeton } = resultat;
  reponse.setCookie(COOKIE_RENOUVELLEMENT, jetonRenouvellement, {
    ...OPTIONS_COOKIE,
    maxAge: DUREE_JETON_RENOUVELLEMENT_MS / 1000,
  });
  return sansJeton;
}

/** Jeton de renouvellement présenté : cookie (web) ou corps (mobile), validé par zod. */
function lireJetonRenouvellement(requete: FastifyRequest): string | undefined {
  const entree = estWeb(requete)
    ? { jetonRenouvellement: requete.cookies[COOKIE_RENOUVELLEMENT] }
    : requete.body;
  return valider(schemaJetonRenouvellement, entree)?.jetonRenouvellement || undefined;
}

function estViolationUnicite(erreur: unknown): boolean {
  return (
    typeof erreur === 'object' && erreur !== null && 'code' in erreur && erreur.code === 'P2002'
  );
}

export async function routesAuth(
  app: FastifyInstance,
  { prisma, limiteParMinute }: { prisma: PrismaClient; limiteParMinute: number },
): Promise<void> {
  await preparerVerificationFactice();

  // Limite par IP et par route, vérifiée avant la lecture du corps : protège du
  // « password spraying » et du coût d'argon2 (~19 Mio par hachage).
  const limite = { config: { rateLimit: { max: limiteParMinute, timeWindow: '1 minute' } } };

  app.post('/auth/inscription', limite, async (requete, reponse) => {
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

    return reponse.status(201).send(repondreAvecJetons(requete, reponse, resultat));
  });

  app.post('/auth/connexion', limite, async (requete, reponse) => {
    const entree = valider(schemaConnexion, requete.body);
    // Bloqué : refus même avec le bon mot de passe, que le numéro existe ou non.
    const tentative = await reserverTentative(prisma, entree.telephone);

    const trouve = await prisma.user.findUnique({
      where: { telephone: entree.telephone },
      select: { ...champsPublics, motDePasseHash: true },
    });

    // Même réponse (et même coût) que le numéro existe ou non.
    if (!trouve) {
      await verificationFactice(entree.motDePasse);
      await enregistrerEchec(prisma, entree.telephone, tentative);
      throw new ErreurHttp(401, MESSAGE_CONNEXION_ECHOUEE);
    }
    const { motDePasseHash, ...utilisateur } = trouve;
    if (!(await verifierMotDePasse(motDePasseHash, entree.motDePasse))) {
      await enregistrerEchec(prisma, entree.telephone, tentative);
      throw new ErreurHttp(401, MESSAGE_CONNEXION_ECHOUEE);
    }

    await effacerEchecs(prisma, entree.telephone);
    const jetons = await emettreJetons(app, prisma, utilisateur);
    return repondreAvecJetons(requete, reponse, { utilisateur, ...jetons });
  });

  app.post('/auth/renouvellement', limite, async (requete, reponse) => {
    const jeton = lireJetonRenouvellement(requete);
    const resultat = jeton ? await renouvelerJetons(app, prisma, jeton) : null;
    if (!resultat) throw new ErreurHttp(401, MESSAGE_SESSION_INVALIDE);
    return repondreAvecJetons(requete, reponse, resultat);
  });

  // Idempotente et muette : 204 même pour un jeton inconnu ou déjà révoqué.
  app.post('/auth/deconnexion', limite, async (requete, reponse) => {
    const jeton = lireJetonRenouvellement(requete);
    if (jeton) await revoquerJeton(prisma, jeton);
    if (estWeb(requete)) reponse.clearCookie(COOKIE_RENOUVELLEMENT, OPTIONS_COOKIE);
    return reponse.status(204).send();
  });
}
