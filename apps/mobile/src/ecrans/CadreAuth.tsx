import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { KitAlert, KitButton, LineAction, PageHeader } from '../components';
import { KeyboardSafe } from '../mobile';
import { space, useKitTheme } from '../theme';

/** Cadre commun des écrans de connexion et d'inscription : titre, alerte, champs, envoi, lien. */
export function CadreAuth({
  titre,
  sousTitre,
  libelleEnvoi,
  envoiEnCours,
  alerte,
  onFermerAlerte,
  onEnvoyer,
  lien,
  children,
}: {
  titre: string;
  sousTitre: string;
  libelleEnvoi: string;
  envoiEnCours: boolean;
  alerte: string | null;
  onFermerAlerte: () => void;
  onEnvoyer: () => void;
  lien: { libelle: string; onPress: () => void };
  children: ReactNode;
}) {
  const { colors } = useKitTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.fond, { backgroundColor: colors.background }]}>
      <KeyboardSafe
        contentContainerStyle={[
          styles.page,
          { paddingTop: insets.top + space.s6, paddingBottom: insets.bottom + space.s6 },
        ]}
      >
        <PageHeader title={titre} subtitle={sousTitre} />
        {alerte ? <KitAlert tone="error" text={alerte} onClose={onFermerAlerte} /> : null}
        <View style={styles.champs}>{children}</View>
        <KitButton
          label={libelleEnvoi}
          size="large"
          expand
          loading={envoiEnCours}
          onPress={onEnvoyer}
        />
        <View style={styles.lien}>
          <LineAction label={lien.libelle} onPress={lien.onPress} />
        </View>
      </KeyboardSafe>
    </View>
  );
}

const styles = StyleSheet.create({
  fond: { flex: 1 },
  page: { paddingHorizontal: space.s4, gap: space.s4 },
  champs: { gap: space.s3 },
  lien: { alignItems: 'center' },
});
