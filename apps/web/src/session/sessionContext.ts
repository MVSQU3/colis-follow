import type { EntreeConnexion, UtilisateurPublic } from '@colis-follow/shared';
import { createContext } from 'react';
import type { OptionsAppel } from '../api/client';
import type { EntreeInscriptionTransitaire } from './gestionnaireSession';

export type EtatSession = 'chargement' | 'connecte' | 'deconnecte';

export interface Session {
  etat: EtatSession;
  utilisateur: UtilisateurPublic | null;
  connecter(entree: EntreeConnexion): Promise<UtilisateurPublic>;
  inscrire(entree: EntreeInscriptionTransitaire): Promise<UtilisateurPublic>;
  deconnecter(): Promise<void>;
  requeteProtegee<T>(chemin: string, options?: Omit<OptionsAppel, 'jeton'>): Promise<T>;
}

export const SessionContext = createContext<Session | null>(null);
