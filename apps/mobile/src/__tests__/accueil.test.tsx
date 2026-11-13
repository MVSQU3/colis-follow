import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useThemeStore } from '../store/themeStore';
import { PALETTES } from '../theme/generated/palettes';
import { KitThemeProvider } from '../theme/KitThemeProvider';
import { useKitTheme } from '../theme/useKitTheme';
import AccueilEcran from '../ecrans/AccueilEcran';
import { creerGestionnaireSession } from '../session/gestionnaireSession';
import { SessionProvider } from '../session/SessionProvider';
import { installerReseau, restaurerReseau } from '../test/reseau';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function ModeRendu() {
  return <Text testID="mode-rendu">{useKitTheme().dark ? 'sombre' : 'clair'}</Text>;
}

const fondDeLaPage = () =>
  StyleSheet.flatten(screen.getByTestId('accueil').props.style).backgroundColor;

const renderPage = async () =>
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <KitThemeProvider>
        <SessionProvider gestionnaire={creerGestionnaireSession()}>
          <AccueilEcran />
        </SessionProvider>
        <ModeRendu />
      </KitThemeProvider>
    </SafeAreaProvider>,
  );

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  useThemeStore.setState({ mode: 'light', paletteId: 'cyan' });
  installerReseau({
    'GET /client/colis/en-attente': { corps: { nombre: 0 } },
    'GET /client/colis?page=1': { corps: { elements: [], total: 0, page: 1, parPage: 20 } },
  });
});
afterEach(restaurerReseau);

describe('page d’accueil', () => {
  it('affiche le titre « Colis Follow » et les trois choix de mode', async () => {
    await renderPage();
    expect(screen.getByText('Colis Follow')).toBeTruthy();
    expect(screen.getByText('Clair')).toBeTruthy();
    expect(screen.getByText('Sombre')).toBeTruthy();
    expect(screen.getByText('Système')).toBeTruthy();
  });

  it('s’affiche en thème clair', async () => {
    await renderPage();
    expect(screen.getByTestId('mode-rendu').props.children).toBe('clair');
    expect(fondDeLaPage()).toBe(PALETTES.cyan.light.background);
  });

  it('s’affiche en thème sombre', async () => {
    useThemeStore.setState({ mode: 'dark' });
    await renderPage();
    expect(screen.getByText('Colis Follow')).toBeTruthy();
    expect(screen.getByTestId('mode-rendu').props.children).toBe('sombre');
    expect(fondDeLaPage()).toBe(PALETTES.cyan.dark.background);
  });

  it('presser « Sombre » passe le thème en sombre, « Clair » le remet en clair', async () => {
    await renderPage();
    await fireEvent.press(screen.getByText('Sombre'));
    expect(useThemeStore.getState().mode).toBe('dark');
    expect(screen.getByTestId('mode-rendu').props.children).toBe('sombre');
    await fireEvent.press(screen.getByText('Clair'));
    expect(useThemeStore.getState().mode).toBe('light');
    expect(screen.getByTestId('mode-rendu').props.children).toBe('clair');
  });

  it('presser « Système » enregistre le mode système', async () => {
    await renderPage();
    await fireEvent.press(screen.getByText('Système'));
    expect(useThemeStore.getState().mode).toBe('system');
  });
});
