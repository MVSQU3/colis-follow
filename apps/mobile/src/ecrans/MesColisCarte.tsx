import { LIBELLES_STATUT, type ColisClientDto } from '@colis-follow/shared';
import { StyleSheet, Text, View } from 'react-native';

import { KitButton, KitCard, StatusBadge } from '../components';
import { space, useKitText } from '../theme';

interface Props {
  /** `null` tant que la liste n'est pas chargée. */
  colis: ColisClientDto[] | null;
  erreur: string | null;
  onReessayer: () => void;
}

/**
 * Colis rattachés au compte, version minimale (code et statut). La liste complète, avec la
 * date prévue, le retard et le détail, arrive avec #35.
 */
export function MesColisCarte({ colis, erreur, onReessayer }: Props) {
  const t = useKitText();
  return (
    <KitCard title="Mes colis" icon="mi:local-shipping">
      {erreur ? (
        <>
          <Text style={[t.bodySm, styles.texte]}>{erreur}</Text>
          <KitButton label="Réessayer" variant="outline" icon="refresh" onPress={onReessayer} />
        </>
      ) : colis && colis.length === 0 ? (
        <Text style={t.bodySm}>Aucun colis suivi pour l’instant.</Text>
      ) : (
        (colis ?? []).map((c) => (
          <View key={c.id} style={styles.ligne}>
            <Text style={[t.mono, styles.code]}>{c.codeSuivi}</Text>
            <StatusBadge label={LIBELLES_STATUT[c.statut]} tone="info" uppercase={false} />
          </View>
        ))
      )}
    </KitCard>
  );
}

const styles = StyleSheet.create({
  texte: { marginBottom: space.s3 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.s3,
    paddingVertical: space.s2,
  },
  code: { flexShrink: 1 },
});
