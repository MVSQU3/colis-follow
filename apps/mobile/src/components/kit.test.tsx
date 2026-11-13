import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  KitAlert,
  KitButton,
  KitCard,
  KitTextField,
  PasswordField,
  Skeleton,
} from '../components';
import { SnackProvider, useKitSnack } from '../core/snack';
import { useThemeStore } from '../store/themeStore';
import { KitThemeProvider } from '../theme/KitThemeProvider';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const renderKit = async (ui: ReactElement) =>
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <KitThemeProvider>
        <SnackProvider>{ui}</SnackProvider>
      </KitThemeProvider>
    </SafeAreaProvider>,
  );

function SnackErreur() {
  const snack = useKitSnack();
  return (
    <Text onPress={() => snack.show('Code de suivi invalide', { kind: 'error' })}>Échouer</Text>
  );
}

describe.each(['light', 'dark'] as const)('composants du kit en mode %s', (mode) => {
  beforeEach(() => useThemeStore.setState({ mode, paletteId: 'cyan' }));

  it('KitTextField affiche son libellé et transmet la saisie', async () => {
    const onChangeText = jest.fn();
    await renderKit(<KitTextField label="Code de suivi" onChangeText={onChangeText} />);
    expect(screen.getByText('Code de suivi')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Code de suivi'), 'ABC123');
    expect(onChangeText).toHaveBeenCalledWith('ABC123');
  });

  it('PasswordField masque puis affiche le mot de passe', async () => {
    await renderKit(<PasswordField label="Mot de passe" generator={false} />);
    expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByLabelText('Afficher'));
    expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(false);
    await fireEvent.press(screen.getByLabelText('Masquer'));
    expect(screen.getByLabelText('Mot de passe').props.secureTextEntry).toBe(true);
  });

  it('KitButton appelle onPress', async () => {
    const onPress = jest.fn();
    await renderKit(<KitButton label="Valider" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Valider'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('KitCard affiche son titre et son contenu', async () => {
    await renderKit(
      <KitCard title="Colis">
        <Text>Contenu</Text>
      </KitCard>,
    );
    expect(screen.getByText('Colis')).toBeTruthy();
    expect(screen.getByText('Contenu')).toBeTruthy();
  });

  it('EmptyState affiche son titre', async () => {
    await renderKit(<EmptyState title="Aucun colis" />);
    expect(screen.getByText('Aucun colis')).toBeTruthy();
  });

  it('ErrorState : « Réessayer » appelle le callback', async () => {
    const onRetry = jest.fn();
    await renderKit(<ErrorState onRetry={onRetry} />);
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('Skeleton s’affiche sans erreur', async () => {
    await renderKit(<Skeleton width={120} />);
    expect(screen.toJSON()).not.toBeNull();
  });

  it('KitAlert affiche titre et texte', async () => {
    await renderKit(<KitAlert tone="error" title="Erreur" text="Colis introuvable." />);
    expect(screen.getByText('Erreur')).toBeTruthy();
    expect(screen.getByText('Colis introuvable.')).toBeTruthy();
  });

  it('un snack d’erreur affiche le message', async () => {
    await renderKit(<SnackErreur />);
    await fireEvent.press(screen.getByText('Échouer'));
    expect(await screen.findByText('Code de suivi invalide')).toBeTruthy();
  });

  it('ConfirmDialog : Confirmer renvoie true, Annuler renvoie false', async () => {
    const onResult = jest.fn();
    await renderKit(
      <ConfirmDialog
        visible
        title="Supprimer ?"
        message="Action définitive."
        onResult={onResult}
      />,
    );
    expect(screen.getByText('Supprimer ?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmer' }));
    expect(onResult).toHaveBeenCalledWith(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Annuler' }));
    expect(onResult).toHaveBeenLastCalledWith(false);
  });
});
