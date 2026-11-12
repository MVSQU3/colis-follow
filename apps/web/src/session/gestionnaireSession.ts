import type { EntreeConnexion, ReponseAuth, UtilisateurPublic } from '@colis-follow/shared';
import { appelerApi, ErreurApi, type OptionsAppel } from '../api/client';

export const MESSAGE_RESERVE_TRANSITAIRES = 'Cet espace est réservé aux transitaires.';
const MESSAGE_SESSION_EXPIREE = 'Session expirée ou invalide. Reconnectez-vous.';
/** Verrou partagé entre onglets : deux renouvellements parallèles seraient vus comme un rejeu. */
const VERROU_RENOUVELLEMENT = 'colis-follow:renouvellement';

export interface EntreeInscriptionTransitaire {
  nom: string;
  nomEntreprise: string;
  telephone: string;
  motDePasse: string;
}

export interface GestionnaireSession {
  utilisateur(): UtilisateurPublic | null;
  abonner(ecouteur: () => void): () => void;
  restaurer(): Promise<UtilisateurPublic | null>;
  connecter(entree: EntreeConnexion): Promise<UtilisateurPublic>;
  inscrire(entree: EntreeInscriptionTransitaire): Promise<UtilisateurPublic>;
  deconnecter(): Promise<void>;
  requeteProtegee<T>(chemin: string, options?: Omit<OptionsAppel, 'jeton'>): Promise<T>;
}

function avecVerrou<T>(tache: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? locks.request(VERROU_RENOUVELLEMENT, tache) : tache();
}

/**
 * Session web du transitaire. Le jeton d'accès reste en mémoire (jamais dans le stockage du
 * navigateur) ; le jeton de renouvellement vit dans un cookie httpOnly géré par l'API.
 */
export function creerGestionnaireSession(): GestionnaireSession {
  let utilisateur: UtilisateurPublic | null = null;
  let jeton: string | null = null;
  let renouvellementEnCours: Promise<string | null> | null = null;
  const ecouteurs = new Set<() => void>();

  const definir = (u: UtilisateurPublic | null, j: string | null) => {
    const change = u !== utilisateur;
    utilisateur = u;
    jeton = j;
    if (change) ecouteurs.forEach((e) => e());
  };

  /** Ouvre la session, ou la referme si le compte n'est pas celui d'un transitaire. */
  const appliquer = async (reponse: ReponseAuth): Promise<UtilisateurPublic> => {
    if (reponse.utilisateur.role !== 'TRANSITAIRE') {
      definir(null, null);
      await appelerApi('/auth/deconnexion', { methode: 'POST' }).catch(() => undefined);
      throw new ErreurApi(403, MESSAGE_RESERVE_TRANSITAIRES);
    }
    definir(reponse.utilisateur, reponse.jetonAcces);
    return reponse.utilisateur;
  };

  /** Renouvelle la session ; un seul renouvellement à la fois. Null si la session est perdue. */
  const renouveler = (): Promise<string | null> => {
    renouvellementEnCours ??= avecVerrou(async () => {
      try {
        await appliquer(await appelerApi<ReponseAuth>('/auth/renouvellement', { methode: 'POST' }));
        return jeton;
      } catch (erreur) {
        if (erreur instanceof ErreurApi && (erreur.statut === 401 || erreur.statut === 403)) {
          definir(null, null);
          return null;
        }
        throw erreur;
      }
    }).finally(() => {
      renouvellementEnCours = null;
    });
    return renouvellementEnCours;
  };

  return {
    utilisateur: () => utilisateur,

    abonner(ecouteur) {
      ecouteurs.add(ecouteur);
      return () => ecouteurs.delete(ecouteur);
    },

    async restaurer() {
      try {
        await renouveler();
      } catch {
        // Serveur injoignable : pas de session restaurée.
      }
      return utilisateur;
    },

    async connecter(entree) {
      return appliquer(
        await appelerApi<ReponseAuth>('/auth/connexion', { methode: 'POST', corps: entree }),
      );
    },

    async inscrire(entree) {
      return appliquer(
        await appelerApi<ReponseAuth>('/auth/inscription', {
          methode: 'POST',
          corps: { role: 'TRANSITAIRE', ...entree },
        }),
      );
    },

    async deconnecter() {
      try {
        await appelerApi('/auth/deconnexion', { methode: 'POST' });
      } finally {
        definir(null, null);
      }
    },

    async requeteProtegee<T>(chemin: string, options: Omit<OptionsAppel, 'jeton'> = {}) {
      const jetonEnvoye = jeton ?? (await renouveler());
      if (!jetonEnvoye) throw new ErreurApi(401, MESSAGE_SESSION_EXPIREE);
      try {
        return await appelerApi<T>(chemin, { ...options, jeton: jetonEnvoye });
      } catch (erreur) {
        if (!(erreur instanceof ErreurApi) || erreur.statut !== 401) throw erreur;
        // Jeton expiré : une autre requête l'a peut-être déjà renouvelé, sinon on le renouvelle.
        const nouveau = jeton && jeton !== jetonEnvoye ? jeton : await renouveler();
        if (!nouveau) throw new ErreurApi(401, MESSAGE_SESSION_EXPIREE);
        return appelerApi<T>(chemin, { ...options, jeton: nouveau });
      }
    },
  };
}
