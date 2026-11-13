import * as SecureStore from 'expo-secure-store';

/** Stockage du seul jeton de renouvellement (SecureStore). Le jeton d'accès n'y va jamais. */
export interface StockageJeton {
  lire(): Promise<string | null>;
  ecrire(jeton: string): Promise<void>;
  effacer(): Promise<void>;
}

export const CLE_JETON_RENOUVELLEMENT = 'colis-follow.jeton-renouvellement';

export const stockageSecurise: StockageJeton = {
  lire: () => SecureStore.getItemAsync(CLE_JETON_RENOUVELLEMENT),
  ecrire: (jeton) => SecureStore.setItemAsync(CLE_JETON_RENOUVELLEMENT, jeton),
  effacer: () => SecureStore.deleteItemAsync(CLE_JETON_RENOUVELLEMENT),
};
