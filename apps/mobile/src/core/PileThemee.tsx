import { Stack } from 'expo-router';

import { useKitTheme } from '../theme/useKitTheme';

/** Pile de routes au fond du thème (sinon le fond clair de la navigation reste visible en sombre). */
export function PileThemee() {
  const { colors } = useKitTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'default',
        contentStyle: { backgroundColor: colors.background },
      }}
    />
  );
}
