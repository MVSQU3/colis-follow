import type { EntreeConnexion, ReponseAuth, UtilisateurPublic } from '@colis-follow/shared';

import { appelerApi, type OptionsAppel } from '../api/client';
import { ErreurApi, MESSAGE_RESERVE_CLIENTS, MESSAGE_SESSION_EXPIREE } from '../api/erreurs';
import { viderCache } from '../cache/cacheColis';
import { stockageCompte, stockageSecurise, type StockageJeton } from './stockageJeton';

/**
 * `injoignable` : jeton conservé mais serveur injoignable à l'ouverture (session non vérifiée).
 * `utilisateur()` donne alors le dernier compte connecté, s'il est connu, pour lire son cache.
 */
export type EtatSession = 'chargement' | 'connecte' | 'deconnecte' | 'injoignable';

export interface EntreeInscriptionClient {
  nom: string;
  telephone: string;
  motDePasse: string;
}

export interface GestionnaireSession {
  etat(): EtatSession;
  utilisateur(): UtilisateurPublic | null;
  abonner(ecouteur: () => void): () => void;
  /** Restaure la session à partir du jeton de SecureStore (ouverture de l'app). */
  restaurer(): Promise<EtatSession>;
  connecter(entree: EntreeConnexion): Promise<UtilisateurPublic>;
  inscrire(entree: EntreeInscriptionClient): Promise<UtilisateurPublic>;
  deconnecter(): Promise<void>;
  /** Appel authentifié : sur 401, un renouvellement (file unique) puis un seul rejeu. */
  requeteProtegee<T>(chemin: string, options?: Omit<OptionsAppel, 'jeton'>): Promise<T>;
}

export interface DependancesSession {
  stockage?: StockageJeton;
  /** Dernier compte connecté (JSON de `UtilisateurPublic`). */
  compte?: StockageJeton;
}

/**
 * Statuts du renouvellement qui signifient « session perdue » : l'API ne renvoie que 401 (jeton
 * expiré ou révoqué) ou 400 (jeton invalide). Un 403 ne peut venir que d'un intermédiaire.
 */
const SESSION_PERDUE = new Set([400, 401]);

/**
 * Délai du renouvellement, plus long qu'une requête ordinaire : abandonner une réponse que le
 * serveur a déjà produite laisserait un jeton consommé, et son rejeu révoquerait toutes les sessions.
 */
export const DELAI_RENOUVELLEMENT_MS = 30_000;

/**
 * Session mobile du client. Le jeton d'accès reste en mémoire ; le jeton de renouvellement vit
 * dans SecureStore. L'API fait tourner ce jeton à chaque renouvellement et révoque toutes les
 * sessions si un jeton déjà consommé revient : renouvellements, ouvertures de session et
 * déconnexion passent donc par une file unique. Le dernier jeton reçu est aussi gardé en mémoire
 * (source prioritaire) : si SecureStore refuse l'écriture, l'ancien jeton est effacé, jamais renvoyé.
 */
export function creerGestionnaireSession({
  stockage = stockageSecurise,
  compte = stockageCompte,
}: DependancesSession = {}): GestionnaireSession {
  let etat: EtatSession = 'chargement';
  let utilisateur: UtilisateurPublic | null = null;
  let jeton: string | null = null;
  let jetonRenouvellement: string | null = null;
  let file: Promise<unknown> = Promise.resolve();
  let renouvellementEnCours: Promise<string | null> | null = null;
  const ecouteurs = new Set<() => void>();

  const definir = (e: EtatSession, u: UtilisateurPublic | null, j: string | null) => {
    const change = e !== etat || u !== utilisateur;
    etat = e;
    utilisateur = u;
    jeton = j;
    if (change) ecouteurs.forEach((ecouteur) => ecouteur());
  };

  /** Exécute la tâche après celles déjà en file (renouvellements, déconnexion). */
  const enFile = <T>(tache: () => Promise<T>): Promise<T> => {
    const resultat = file.then(tache, tache);
    file = resultat.catch(() => undefined);
    return resultat;
  };

  /**
   * Vrai quand SecureStore n'a pas pu être effacé : il peut contenir un jeton consommé ou
   * révoqué, dont le rejeu ferait révoquer toutes les sessions. Il n'est alors plus relu pendant
   * cette exécution, jusqu'à la prochaine écriture réussie. (Au redémarrage suivant, le risque
   * résiduel est celui d'un trousseau resté inaccessible en écriture comme en effacement.)
   */
  let stockageCompromis = false;

  const effacerStockage = async () => {
    try {
      await stockage.effacer();
      stockageCompromis = false;
    } catch {
      stockageCompromis = true;
    }
  };

  const ouvrir = async (reponse: ReponseAuth): Promise<UtilisateurPublic> => {
    jetonRenouvellement = reponse.jetonRenouvellement ?? null;
    if (!jetonRenouvellement) {
      // Pas de nouveau jeton : l'ancien, peut-être consommé, ne doit pas rester.
      await effacerStockage();
    } else {
      try {
        await stockage.ecrire(jetonRenouvellement);
        stockageCompromis = false;
      } catch {
        // SecureStore indisponible : le jeton reste en mémoire pour cette exécution.
        await effacerStockage();
      }
    }
    definir('connecte', reponse.utilisateur, reponse.jetonAcces);
    // Pour l'ouverture hors connexion ; un échec d'écriture ne bloque pas la session.
    await compte.ecrire(JSON.stringify(reponse.utilisateur)).catch(() => undefined);
    return reponse.utilisateur;
  };

  const lireCompte = async (): Promise<UtilisateurPublic | null> => {
    try {
      const brut = await compte.lire();
      if (!brut) return null;
      const lu = JSON.parse(brut) as Partial<UtilisateurPublic> | null;
      return lu && typeof lu.id === 'string' ? (lu as UtilisateurPublic) : null;
    } catch {
      return null;
    }
  };

  /** Toute fermeture de session (déconnexion, session perdue, compte refusé) vide le cache. */
  const fermer = async () => {
    jetonRenouvellement = null;
    definir('deconnecte', null, null);
    await Promise.all([effacerStockage(), compte.effacer().catch(() => undefined), viderCache()]);
  };

  /**
   * L'app est réservée aux clients : un autre compte (transitaire) n'ouvre jamais de session. Son
   * jeton de renouvellement est révoqué tout de suite, sans être écrit dans SecureStore. Vrai si
   * le compte est refusé.
   */
  const refuserSiNonClient = async (reponse: ReponseAuth): Promise<boolean> => {
    if (reponse.utilisateur.role === 'CLIENT') return false;
    const recu = reponse.jetonRenouvellement;
    if (recu) {
      await appelerApi('/auth/deconnexion', {
        methode: 'POST',
        corps: { jetonRenouvellement: recu },
      }).catch(() => undefined);
    }
    await fermer();
    return true;
  };

  /** Ouvre la session d'un client ; refuse (403) tout autre compte. */
  const ouvrirClient = async (reponse: ReponseAuth): Promise<UtilisateurPublic> => {
    if (await refuserSiNonClient(reponse)) throw new ErreurApi(403, MESSAGE_RESERVE_CLIENTS);
    return ouvrir(reponse);
  };

  const lireJetonRenouvellement = async () =>
    jetonRenouvellement ?? (stockageCompromis ? null : await stockage.lire());

  const tacheRenouvellement = async (): Promise<string | null> => {
    const stocke = await lireJetonRenouvellement();
    if (!stocke) {
      // Sans jeton, aucune session : un compte gardé et un cache restés d'avant sont effacés.
      await fermer();
      return null;
    }
    try {
      const reponse = await appelerApi<ReponseAuth>('/auth/renouvellement', {
        methode: 'POST',
        corps: { jetonRenouvellement: stocke },
        delaiMs: DELAI_RENOUVELLEMENT_MS,
      });
      if (await refuserSiNonClient(reponse)) return null;
      await ouvrir(reponse);
      return reponse.jetonAcces;
    } catch (erreur) {
      if (erreur instanceof ErreurApi && SESSION_PERDUE.has(erreur.statut)) {
        await fermer();
        return null;
      }
      throw erreur;
    }
  };

  /** Renouvelle la session ; un seul renouvellement à la fois. Null si la session est perdue. */
  const renouveler = (): Promise<string | null> => {
    if (!renouvellementEnCours) {
      const promesse: Promise<string | null> = enFile(tacheRenouvellement).finally(() => {
        if (renouvellementEnCours === promesse) renouvellementEnCours = null;
      });
      renouvellementEnCours = promesse;
    }
    return renouvellementEnCours;
  };

  return {
    etat: () => etat,
    utilisateur: () => utilisateur,

    abonner(ecouteur) {
      ecouteurs.add(ecouteur);
      return () => {
        ecouteurs.delete(ecouteur);
      };
    },

    async restaurer() {
      // Déjà connecté (ex. « Réessayer ») : rien à restaurer, pas de rotation inutile.
      if (etat === 'connecte') return etat;
      try {
        await renouveler();
      } catch {
        // Serveur injoignable ou indisponible (5xx, 429) : jeton conservé, session à vérifier
        // plus tard. Une session ouverte entre-temps (connexion) n'est pas touchée.
        if (etat === 'chargement' || etat === 'injoignable') {
          const connu = await lireCompte();
          // Une session ouverte pendant la lecture n'est pas écrasée.
          if (etat === 'chargement' || etat === 'injoignable') definir('injoignable', connu, null);
        }
      }
      return etat;
    },

    async connecter(entree) {
      const reponse = await appelerApi<ReponseAuth>('/auth/connexion', {
        methode: 'POST',
        corps: entree,
      });
      // Après un renouvellement ou une déconnexion en cours, qui écraseraient sinon cette session.
      return enFile(() => ouvrirClient(reponse));
    },

    async inscrire(entree) {
      const reponse = await appelerApi<ReponseAuth>('/auth/inscription', {
        methode: 'POST',
        corps: { ...entree, role: 'CLIENT' },
      });
      return enFile(() => ouvrirClient(reponse));
    },

    deconnecter() {
      // Dans la file : jamais en même temps qu'un renouvellement (sinon rejeu vu par l'API).
      return enFile(async () => {
        try {
          const stocke = await lireJetonRenouvellement();
          if (stocke) {
            await appelerApi('/auth/deconnexion', {
              methode: 'POST',
              corps: { jetonRenouvellement: stocke },
            });
          }
        } catch {
          // Révocation non confirmée : le jeton est tout de même oublié sur l'appareil.
        } finally {
          await fermer();
        }
      });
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
