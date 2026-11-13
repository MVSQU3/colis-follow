/** Stockage du seul jeton de renouvellement (SecureStore). Le jeton d'accès n'y va jamais. */
export interface StockageJeton {
  lire(): Promise<string | null>;
  ecrire(jeton: string): Promise<void>;
  effacer(): Promise<void>;
}

export const CLE_JETON_RENOUVELLEMENT = 'colis-follow.jeton-renouvellement';

export const stockageSecurise: StockageJeton = {
  async lire() {
    throw new Error('non implémenté');
  },
  async ecrire() {
    throw new Error('non implémenté');
  },
  async effacer() {
    throw new Error('non implémenté');
  },
};
