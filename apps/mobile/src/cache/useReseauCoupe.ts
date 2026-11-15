import { useNetworkState } from 'expo-network';

/**
 * Vrai quand le téléphone signale l'absence de réseau ou d'accès à Internet (US-10). Un état
 * encore inconnu (`undefined`) n'est pas considéré comme coupé : l'échec d'une requête
 * (`ErreurApi.estInjoignable`) prend alors le relais.
 */
export function useReseauCoupe(): boolean {
  const { isConnected, isInternetReachable } = useNetworkState();
  return isConnected === false || isInternetReachable === false;
}
