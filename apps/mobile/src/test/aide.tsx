import type { ReactNode } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SnackProvider } from '../core/snack';
import { creerGestionnaireSession } from '../session/gestionnaireSession';
import { SessionProvider } from '../session/SessionProvider';
import { KitThemeProvider } from '../theme/KitThemeProvider';

export const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** Enveloppe commune des tests d'écran : zone sûre, thème, snacks et session réelle. */
export function Fournisseurs({ children }: { children: ReactNode }) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <KitThemeProvider>
        <SnackProvider>
          <SessionProvider gestionnaire={creerGestionnaireSession()}>{children}</SessionProvider>
        </SnackProvider>
      </KitThemeProvider>
    </SafeAreaProvider>
  );
}
