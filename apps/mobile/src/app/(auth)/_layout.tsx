import { Redirect } from 'expo-router';

import { PileThemee } from '../../core/PileThemee';
import { useSession } from '../../session/useSession';

/** Écrans de connexion et d'inscription : un client déjà connecté va directement à l'accueil. */
export default function AuthLayout() {
  const { etat } = useSession();
  if (etat === 'chargement') return null;
  if (etat === 'connecte') return <Redirect href="/" />;
  return <PileThemee />;
}
