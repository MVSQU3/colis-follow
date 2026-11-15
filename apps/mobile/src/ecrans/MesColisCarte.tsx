import { LIBELLES_STATUT, type ColisClientDto } from '@colis-follow/shared';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from 'react-native-paper';

import { joursRetardAffiches, toneStatut } from '../colis/affichage';
import { EmptyState, KitButton, KitCard, SkeletonListTile, StatusBadge } from '../components';
import { formaterJour, libelleRetard } from '../core/dates';
import { space, useKitText, useKitTheme } from '../theme';

interface Props {
  /** `null` tant que la première page n'est pas chargée. */
  colis: ColisClientDto[] | null;
  /** Nombre total de colis rattachés (toutes pages). */
  total: number;
  erreur: string | null;
  onReessayer: () => void;
  onVoirPlus: () => void;
  chargementSuite: boolean;
  /** Hors connexion : liste du cache, sans « Voir plus ». */
  horsLigne?: boolean;
}

/**
 * Colis rattachés au compte : code, statut, date prévue et retard (US-05). Une ligne ouvre le
 * détail du colis.
 */
export function MesColisCarte({
  colis,
  total,
  erreur,
  onReessayer,
  onVoirPlus,
  chargementSuite,
  horsLigne = false,
}: Props) {
  const t = useKitText();
  return (
    <KitCard title="Mes colis" icon="mi:local-shipping">
      {erreur ? (
        <>
          <Text style={[t.bodySm, styles.texte]}>{erreur}</Text>
          <KitButton label="Réessayer" variant="outline" icon="refresh" onPress={onReessayer} />
        </>
      ) : colis === null ? (
        <View testID="colis-chargement">
          <SkeletonListTile />
          <SkeletonListTile />
        </View>
      ) : colis.length === 0 ? (
        <EmptyState
          compact
          icon="package-variant"
          title="Aucun colis suivi"
          subtitle="Saisissez le code de suivi reçu de votre transitaire pour ajouter un colis."
        />
      ) : (
        <>
          {colis.map((c) => (
            <LigneColis key={c.id} colis={c} />
          ))}
          {colis.length < total && !horsLigne ? (
            <KitButton
              label="Voir plus"
              variant="outline"
              icon="chevron-down"
              loading={chargementSuite}
              onPress={onVoirPlus}
              style={styles.voirPlus}
            />
          ) : null}
        </>
      )}
    </KitCard>
  );
}

function LigneColis({ colis }: { colis: ColisClientDto }) {
  const t = useKitText();
  const { kit } = useKitTheme();
  const router = useRouter();
  const retard = joursRetardAffiches(colis);
  const statut = LIBELLES_STATUT[colis.statut];
  const prevu = `Prévu le ${formaterJour(colis.datePrevueCourante)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[colis.codeSuivi, statut, prevu, retard ? libelleRetard(retard) : null]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Ouvre le détail du colis"
      onPress={() => router.push(`/colis/${colis.id}`)}
      style={({ pressed }) => [
        styles.ligne,
        { borderBottomColor: kit.divider },
        pressed && styles.appuye,
      ]}
    >
      <View style={styles.contenu}>
        <View style={styles.rangee}>
          <Text style={[t.mono, styles.code]}>{colis.codeSuivi}</Text>
          <StatusBadge label={statut} tone={toneStatut(colis.statut)} uppercase={false} />
        </View>
        <View style={styles.rangee}>
          <Text style={[t.bodySm, { color: kit.textSecondary }]}>{prevu}</Text>
          {retard ? (
            <StatusBadge label={libelleRetard(retard)} tone="warning" uppercase={false} />
          ) : null}
        </View>
      </View>
      <Icon source="chevron-right" size={20} color={kit.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  texte: { marginBottom: space.s3 },
  ligne: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s2,
    paddingVertical: space.s3,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  appuye: { opacity: 0.6 },
  contenu: { flex: 1, gap: space.s1 },
  rangee: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: space.s2,
  },
  code: { flexShrink: 1 },
  voirPlus: { marginTop: space.s3 },
});
