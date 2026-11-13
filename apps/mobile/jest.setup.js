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
