import type { UtilisateurPublic } from '@colis-follow/shared';
import {
  createContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import {
  creerGestionnaireSession,
  type EtatSession,
  type GestionnaireSession,
} from './gestionnaireSession';

export interface Session {
  etat: EtatSession;
  utilisateur: UtilisateurPublic | null;
  restaurer: GestionnaireSession['restaurer'];
  connecter: GestionnaireSession['connecter'];
  inscrire: GestionnaireSession['inscrire'];
  deconnecter: GestionnaireSession['deconnecter'];
  requeteProtegee: GestionnaireSession['requeteProtegee'];
  /**
   * Identifiant du compte dont la session est ouverte, lu au moment de l'appel (null sinon).
   * Une réponse arrivée après une déconnexion ou un changement de compte n'écrit pas le cache.
   */
  compteConnecte: () => string | null;
}

export const SessionContext = createContext<Session | null>(null);

/** Fournit la session et la restaure au montage (ouverture de l'app). */
export function SessionProvider({
  children,
  gestionnaire: injecte,
}: {
  children: ReactNode;
  gestionnaire?: GestionnaireSession;
}) {
  const [g] = useState(() => injecte ?? creerGestionnaireSession());
  const etat = useSyncExternalStore(g.abonner, g.etat);
  const utilisateur = useSyncExternalStore(g.abonner, g.utilisateur);

  // Une seule restauration, même si l'effet est rejoué (mode strict).
  const restauree = useRef(false);
  useEffect(() => {
    if (restauree.current) return;
    restauree.current = true;
    void g.restaurer();
  }, [g]);

  const session = useMemo<Session>(
    () => ({
      etat,
      utilisateur,
      restaurer: g.restaurer,
      connecter: g.connecter,
      inscrire: g.inscrire,
      deconnecter: g.deconnecter,
      requeteProtegee: g.requeteProtegee,
      compteConnecte: () => (g.etat() === 'connecte' ? (g.utilisateur()?.id ?? null) : null),
    }),
    [etat, utilisateur, g],
  );

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
