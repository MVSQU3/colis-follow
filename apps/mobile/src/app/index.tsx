import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KitCard, PageHeader, SegmentedToggle, type SegmentOption } from '../components';
import { useThemeStore, type ModePreference } from '../store/themeStore';
import { space, useKitText, useKitTheme } from '../theme';

const MODES: SegmentOption<ModePreference>[] = [
  { value: 'light', label: 'Clair', icon: 'mi:light-mode' },
  { value: 'dark', label: 'Sombre', icon: 'mi:dark-mode' },
  { value: 'system', label: 'Système', icon: 'mi:brightness-auto' },
];

/** Page d'exemple : vérifie le thème du kit (polices, couleurs, clair / sombre) dans Expo Go. */
export default function Accueil() {
  const { colors } = useKitTheme();
  const t = useKitText();
  const insets = useSafeAreaInsets();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);

  return (
    <ScrollView
      testID="accueil"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + space.s4, paddingBottom: insets.bottom + space.s4 },
      ]}
    >
      <PageHeader
        title="Colis Follow"
        subtitle="Suivi de vos colis de la Chine à l’Afrique de l’Ouest"
      />
      <KitCard title="Apparence" icon="mi:palette">
        <Text style={[t.bodySm, styles.texte]}>
          Choisissez le thème de l’application, ou suivez celui du téléphone.
        </Text>
        <SegmentedToggle options={MODES} value={mode} onChange={setMode} expand />
      </KitCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.s4, gap: space.s4 },
  texte: { marginBottom: space.s3 },
});
