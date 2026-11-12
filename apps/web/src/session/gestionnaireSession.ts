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

/**
 * Marqueur (non secret) d'une déconnexion que le serveur n'a pas confirmée : le cookie de
 * renouvellement est peut-être encore valide. Tant qu'il est posé, la restauration finalise la
 * déconnexion au lieu de rouvrir la session (poste partagé, réseau coupé, limite de débit).
 */
const DECONNEXION_EN_ATTENTE = 'colis-follow:deconnexion-en-attente';

function marquerDeconnexionEnAttente(enAttente: boolean): void {
  try {
    if (enAttente) localStorage.setItem(DECONNEXION_EN_ATTENTE, '1');
    else localStorage.removeItem(DECONNEXION_EN_ATTENTE);
  } catch {
    // Stockage indisponible (navigation privée stricte) : rien de plus à faire.
  }
}

function deconnexionEnAttente(): boolean {
  try {
    return localStorage.getItem(DECONNEXION_EN_ATTENTE) === '1';
  } catch {
    return false;
  }
}

/**
 * Exécute la tâche sous le verrou partagé entre onglets. `navigator.locks` n'existe qu'en
 * contexte sécurisé (HTTPS ou localhost) : ailleurs, seule la promesse partagée sérialise.
 */
function avecVerrou<T>(tache: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  return locks ? locks.request(VERROU_RENOUVELLEMENT, tache) : tache();
}

/** Révoque le jeton de renouvellement (cookie) ; lève si le serveur ne l'a pas confirmé. */
async function revoquerCoteServeur(): Promise<void> {
  try {
    await avecVerrou(() => appelerApi('/auth/deconnexion', { methode: 'POST' }));
    marquerDeconnexionEnAttente(false);
  } catch (erreur) {
    marquerDeconnexionEnAttente(true);
    throw erreur;
  }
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
      if (deconnexionEnAttente()) {
        // La dernière déconnexion n'a pas été confirmée : on la termine, sans rouvrir la session.
        await revoquerCoteServeur().catch(() => undefined);
        return null;
      }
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
      // Révoquer le jeton pendant un renouvellement serait vu comme un rejeu (toutes les sessions
      // révoquées) ou laisserait le renouvellement reposer un cookie : on attend qu'il se termine,
      // puis on se déconnecte sous le même verrou entre onglets.
      await renouvellementEnCours?.catch(() => undefined);
      try {
        await revoquerCoteServeur();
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
