import type { UtilisateurPublic } from '@colis-follow/shared';
import { createContext, type ReactNode } from 'react';

import type { EtatSession, GestionnaireSession } from './gestionnaireSession';

export interface Session {
  etat: EtatSession;
  utilisateur: UtilisateurPublic | null;
  restaurer: GestionnaireSession['restaurer'];
  connecter: GestionnaireSession['connecter'];
  inscrire: GestionnaireSession['inscrire'];
  deconnecter: GestionnaireSession['deconnecter'];
  requeteProtegee: GestionnaireSession['requeteProtegee'];
}

export const SessionContext = createContext<Session | null>(null);

/** Fournit la session et la restaure au montage (ouverture de l'app). */
export function SessionProvider(_props: { children: ReactNode; gestionnaire?: GestionnaireSession }): ReactNode {
  throw new Error('non implémenté');
}
