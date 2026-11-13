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

/* RG-06 : fuseau du téléphone figé (UTC+1, sans heure d'été) pour des dates locales déterministes. */
process.env.TZ = 'Africa/Lagos';
