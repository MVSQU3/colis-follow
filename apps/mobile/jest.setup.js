/* Repris de ui-kit-react-native (jest.setup.js) : mocks des modules natifs utilisés par le kit. */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  performAndroidHapticsAsync: jest.fn(() => Promise.resolve()),
  AndroidHaptics: { Segment_Tick: 'segment-tick' },
}));
jest.mock('@expo/vector-icons', () => {
  const { Text } = require('react-native');
  const icon = () => {
    const Icon = ({ name }) => require('react').createElement(Text, null, name);
    Icon.font = {};
    return Icon;
  };
  return { MaterialCommunityIcons: icon(), MaterialIcons: icon() };
});
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => {
  const { Text } = require('react-native');
  const Icon = ({ name }) => require('react').createElement(Text, null, name);
  return { __esModule: true, default: Icon };
});

/* expo-secure-store en mémoire ; `__vider()` remet le coffre à zéro entre deux tests. */
jest.mock('expo-secure-store', () => {
  const coffre = new Map();
  return {
    getItemAsync: jest.fn(async (cle) => (coffre.has(cle) ? coffre.get(cle) : null)),
    setItemAsync: jest.fn(async (cle, valeur) => {
      coffre.set(cle, valeur);
    }),
    deleteItemAsync: jest.fn(async (cle) => {
      coffre.delete(cle);
    }),
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
    __vider: () => coffre.clear(),
  };
});

/* RG-06 : le fuseau de test (UTC+1) est fixé dans jest.global-setup.js. */

/*
 * expo-network simulé : état modulaire (connecté par défaut) lu par `useNetworkState`, qui re-rend
 * les composants à chaque changement. Les tests le pilotent par `src/test/etatReseau.ts`
 * (`__definirReseau(partiel)`, `__reinitialiserReseau()`).
 */
jest.mock('expo-network', () => {
  const React = require('react');
  const DEFAUT = { isConnected: true, isInternetReachable: true, type: 'WIFI' };
  let etat = { ...DEFAUT };
  const ecouteurs = new Set();
  const abonner = (ecouteur) => {
    ecouteurs.add(ecouteur);
    return () => ecouteurs.delete(ecouteur);
  };
  const definir = (suivant) => {
    etat = suivant;
    ecouteurs.forEach((ecouteur) => ecouteur());
  };
  return {
    useNetworkState: () => React.useSyncExternalStore(abonner, () => etat),
    getNetworkStateAsync: jest.fn(async () => etat),
    addNetworkStateListener: jest.fn((ecouteur) => {
      const surChangement = () => ecouteur(etat);
      ecouteurs.add(surChangement);
      return { remove: () => ecouteurs.delete(surChangement) };
    }),
    __definirReseau: (partiel) => definir({ ...etat, ...partiel }),
    __reinitialiserReseau: () => definir({ ...DEFAUT }),
  };
});
