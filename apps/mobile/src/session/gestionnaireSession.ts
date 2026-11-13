import type { EntreeConnexion, ReponseAuth, UtilisateurPublic } from '@colis-follow/shared';

import { appelerApi, type OptionsAppel } from '../api/client';
import { ErreurApi, MESSAGE_SESSION_EXPIREE } from '../api/erreurs';
import { stockageSecurise, type StockageJeton } from './stockageJeton';

/** `injoignable` : jeton conservé mais serveur injoignable à l'ouverture (session non vérifiée). */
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
}

/** Statuts du renouvellement qui signifient « session perdue » (jeton expiré, révoqué ou invalide). */
const SESSION_PERDUE = new Set([400, 401, 403]);

/**
 * Session mobile du client. Le jeton d'accès reste en mémoire ; le jeton de renouvellement vit
 * dans SecureStore. L'API fait tourner ce jeton à chaque renouvellement et révoque toutes les
 * sessions si un jeton déjà consommé revient : renouvellements et déconnexion passent donc par
 * une file unique, et le nouveau jeton est stocké avant toute autre requête.
 */
export function creerGestionnaireSession({
  stockage = stockageSecurise,
}: DependancesSession = {}): GestionnaireSession {
  let etat: EtatSession = 'chargement';
  let utilisateur: UtilisateurPublic | null = null;
  let jeton: string | null = null;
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

  const ouvrir = async (reponse: ReponseAuth): Promise<UtilisateurPublic> => {
    if (reponse.jetonRenouvellement) await stockage.ecrire(reponse.jetonRenouvellement);
    definir('connecte', reponse.utilisateur, reponse.jetonAcces);
    return reponse.utilisateur;
  };

  const fermer = async () => {
    await stockage.effacer();
    definir('deconnecte', null, null);
  };

  const tacheRenouvellement = async (): Promise<string | null> => {
    const stocke = await stockage.lire();
    if (!stocke) {
      definir('deconnecte', null, null);
      return null;
    }
    try {
      const reponse = await appelerApi<ReponseAuth>('/auth/renouvellement', {
        methode: 'POST',
        corps: { jetonRenouvellement: stocke },
      });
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
      try {
        await renouveler();
      } catch {
        // Serveur injoignable (ou en erreur) : jeton conservé, session à vérifier plus tard.
        definir('injoignable', null, null);
      }
      return etat;
    },

    async connecter(entree) {
      return ouvrir(
        await appelerApi<ReponseAuth>('/auth/connexion', { methode: 'POST', corps: entree }),
      );
    },

    async inscrire(entree) {
      return ouvrir(
        await appelerApi<ReponseAuth>('/auth/inscription', {
          methode: 'POST',
          corps: { role: 'CLIENT', ...entree },
        }),
      );
    },

    deconnecter() {
      // Dans la file : jamais en même temps qu'un renouvellement (sinon rejeu vu par l'API).
      return enFile(async () => {
        try {
          const stocke = await stockage.lire();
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
