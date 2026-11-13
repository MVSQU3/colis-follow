import type { EntreeConnexion, UtilisateurPublic } from '@colis-follow/shared';

import type { OptionsAppel } from '../api/client';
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

export function creerGestionnaireSession(
  { stockage: _stockage = stockageSecurise }: DependancesSession = {},
): GestionnaireSession {
  throw new Error('non implémenté');
}
