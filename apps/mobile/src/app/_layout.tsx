import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SnackProvider } from '../core/snack';
import { SessionProvider } from '../session/SessionProvider';
import { useSession } from '../session/useSession';
import { FONT_ASSETS } from '../theme/fonts';
import { KitThemeProvider } from '../theme/KitThemeProvider';
import { useKitTheme } from '../theme/useKitTheme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Pile de routes au fond du thème (sinon le fond clair de la navigation reste visible en sombre). */
function ThemedStack() {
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

/** Garde l'écran de démarrage jusqu'aux polices et à la restauration de la session. */
function Racine() {
  const [loaded, error] = useFonts(FONT_ASSETS);
  const { etat } = useSession();
  const pret = (loaded || !!error) && etat !== 'chargement';
  useEffect(() => {
    if (pret) SplashScreen.hideAsync().catch(() => undefined);
  }, [pret]);
  if (!pret) return null;

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <KitThemeProvider>
          <SnackProvider>
            <ThemedStack />
          </SnackProvider>
        </KitThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <Racine />
    </SessionProvider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
