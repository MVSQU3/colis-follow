import { act } from '@testing-library/react-native';
import * as Network from 'expo-network';

interface EtatPartiel {
  isConnected?: boolean;
  isInternetReachable?: boolean;
  type?: string;
}
const simulation = Network as unknown as {
  __definirReseau: (partiel: EtatPartiel) => void;
  __reinitialiserReseau: () => void;
};

/** Téléphone sans réseau selon expo-network. */
export const HORS_LIGNE: EtatPartiel = { isConnected: false, isInternetReachable: false };

/** Change l'état réseau de la simulation expo-network (dans `act`, les écrans se mettent à jour). */
export const definirReseau = (partiel: EtatPartiel) =>
  act(async () => {
    simulation.__definirReseau(partiel);
  });

/** Remet l'état par défaut (connecté) ; à appeler dans `beforeEach`, avant le rendu. */
export const reinitialiserReseau = () => simulation.__reinitialiserReseau();
