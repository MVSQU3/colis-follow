import { Redirect } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { MESSAGE_INJOIGNABLE } from '../../api/erreurs';
import { ErrorState } from '../../components';
import { PileThemee } from '../../core/PileThemee';
import { useSession } from '../../session/useSession';
import { useKitTheme } from '../../theme/useKitTheme';

/**
 * Écrans réservés au client connecté : sans session, retour à la connexion. Serveur injoignable
 * à l'ouverture (jeton conservé mais non vérifié) : avec un compte connu, consultation du cache
 * en lecture seule (US-10) ; sinon, message et nouvel essai.
 */
export default function ProtegeLayout() {
  const { etat, utilisateur, restaurer } = useSession();
  const { colors } = useKitTheme();
  if (etat === 'chargement') return null;
  if (etat === 'deconnecte') return <Redirect href="/connexion" />;
  if (etat === 'injoignable' && !utilisateur) {
    return (
      <View style={[styles.centre, { backgroundColor: colors.background }]}>
        <ErrorState
          title="Connexion impossible"
          subtitle={MESSAGE_INJOIGNABLE}
          onRetry={() => void restaurer()}
        />
      </View>
    );
  }
  return <PileThemee />;
}

const styles = StyleSheet.create({ centre: { flex: 1, justifyContent: 'center' } });
