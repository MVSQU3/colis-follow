import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { RouteFallback } from '../components/layout/RouteFallback';
import { useSession } from './useSession';

/** Réserve son contenu à un transitaire connecté ; sinon renvoie vers la connexion. */
export function RouteProtegee({ children }: { children: ReactNode }) {
  const { etat } = useSession();
  const { pathname, search } = useLocation();
  if (etat === 'chargement') return <RouteFallback />;
  if (etat === 'deconnecte') {
    const retour = encodeURIComponent(pathname + search);
    return <Navigate to={`/connexion?retour=${retour}`} replace />;
  }
  return children;
}
