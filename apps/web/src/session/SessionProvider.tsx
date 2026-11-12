import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { creerGestionnaireSession } from './gestionnaireSession';
import { SessionContext, type Session } from './sessionContext';

/** Fournit la session du transitaire ; la restaure au chargement via le cookie de renouvellement. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [gestionnaire] = useState(creerGestionnaireSession);
  const [restaurationFaite, setRestaurationFaite] = useState(false);
  const utilisateur = useSyncExternalStore(gestionnaire.abonner, gestionnaire.utilisateur);

  useEffect(() => {
    let actif = true;
    // Sous StrictMode l'effet s'exécute deux fois : le gestionnaire mutualise le renouvellement.
    void gestionnaire.restaurer().finally(() => {
      if (actif) setRestaurationFaite(true);
    });
    return () => {
      actif = false;
    };
  }, [gestionnaire]);

  const session = useMemo<Session>(
    () => ({
      etat: utilisateur ? 'connecte' : restaurationFaite ? 'deconnecte' : 'chargement',
      utilisateur,
      connecter: gestionnaire.connecter,
      inscrire: gestionnaire.inscrire,
      deconnecter: gestionnaire.deconnecter,
      requeteProtegee: gestionnaire.requeteProtegee,
    }),
    [gestionnaire, utilisateur, restaurationFaite],
  );

  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}
