export const MESSAGE_PAR_DEFAUT = 'Une erreur est survenue. Réessayez.';
export const MESSAGE_INJOIGNABLE = 'Impossible de joindre le serveur. Vérifiez votre connexion.';
export const MESSAGE_SESSION_EXPIREE = 'Session expirée ou invalide. Reconnectez-vous.';
export const MESSAGE_RESERVE_CLIENTS = 'Cette application est réservée aux clients.';

/** Erreur typée de l'API. `statut` 0 : serveur injoignable (réseau coupé, délai dépassé). */
export class ErreurApi extends Error {
  constructor(
    readonly statut: number,
    message: string,
    readonly champs?: Record<string, string>,
    /** 429 : secondes à attendre avant un nouvel essai (en-tête `Retry-After`). */
    readonly attenteSecondes?: number,
  ) {
    super(message);
    this.name = 'ErreurApi';
  }

  get estInjoignable(): boolean {
    return this.statut === 0;
  }
}
