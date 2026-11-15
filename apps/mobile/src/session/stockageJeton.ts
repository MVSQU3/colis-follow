import * as SecureStore from 'expo-secure-store';

/** Stockage du seul jeton de renouvellement (SecureStore). Le jeton d'accès n'y va jamais. */
export interface StockageJeton {
  lire(): Promise<string | null>;
  ecrire(jeton: string): Promise<void>;
  effacer(): Promise<void>;
}

export const CLE_JETON_RENOUVELLEMENT = 'colis-follow.jeton-renouvellement';

/** iOS : jamais copié vers un autre appareil (sauvegarde, trousseau iCloud). */
const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const stockageSecurise: StockageJeton = {
  lire: () => SecureStore.getItemAsync(CLE_JETON_RENOUVELLEMENT, OPTIONS),
  ecrire: (jeton) => SecureStore.setItemAsync(CLE_JETON_RENOUVELLEMENT, jeton, OPTIONS),
  effacer: () => SecureStore.deleteItemAsync(CLE_JETON_RENOUVELLEMENT, OPTIONS),
};

/**
 * Dernier compte connecté (profil public, JSON), pour ouvrir le cache hors connexion (US-10)
 * quand le serveur est injoignable au démarrage. Effacé à chaque fermeture de session.
 */
export const CLE_UTILISATEUR = 'colis-follow.utilisateur';

export const stockageCompte: StockageJeton = {
  lire: () => SecureStore.getItemAsync(CLE_UTILISATEUR, OPTIONS),
  ecrire: (compte) => SecureStore.setItemAsync(CLE_UTILISATEUR, compte, OPTIONS),
  effacer: () => SecureStore.deleteItemAsync(CLE_UTILISATEUR, OPTIONS),
};
