import type { ColisClientDto } from '@colis-follow/shared';
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MESSAGE_PAR_DEFAUT, ErreurApi } from '../api/erreurs';
import { compterEnAttente, listerMesColis } from '../colis/api';
import { KitButton, KitCard, PageHeader, SegmentedToggle, type SegmentOption } from '../components';
import { useSession } from '../session/useSession';
import { useThemeStore, type ModePreference } from '../store/themeStore';
import { space, useKitText, useKitTheme } from '../theme';
import { MesColisCarte } from './MesColisCarte';
import { RattachementCarte } from './RattachementCarte';

const MODES: SegmentOption<ModePreference>[] = [
  { value: 'light', label: 'Clair', icon: 'mi:light-mode' },
  { value: 'dark', label: 'Sombre', icon: 'mi:dark-mode' },
  { value: 'system', label: 'Système', icon: 'mi:brightness-auto' },
];

/**
 * Accueil du client connecté : rattachement d'un colis par code (ADR 0003), colis suivis
 * (version minimale en attendant #35), apparence et déconnexion. Le retour à la connexion est
 * fait par le layout `(protege)`.
 */
export default function AccueilEcran() {
  const { colors } = useKitTheme();
  const t = useKitText();
  const insets = useSafeAreaInsets();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const { etat, utilisateur, deconnecter, requeteProtegee } = useSession();
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);
  const [enAttente, setEnAttente] = useState<number | null>(null);
  const [mesColis, setMesColis] = useState<ColisClientDto[] | null>(null);
  const [erreurListe, setErreurListe] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setErreurListe(null);
    const [nombre, colis] = await Promise.allSettled([
      compterEnAttente(requeteProtegee),
      listerMesColis(requeteProtegee),
    ]);
    if (nombre.status === 'fulfilled') setEnAttente(nombre.value);
    if (colis.status === 'fulfilled') setMesColis(colis.value);
    else {
      const e = colis.reason;
      setErreurListe(e instanceof ErreurApi ? e.message : MESSAGE_PAR_DEFAUT);
    }
  }, [requeteProtegee]);

  useEffect(() => {
    if (etat === 'connecte') void charger();
  }, [etat, charger]);

  const seDeconnecter = async () => {
    setDeconnexionEnCours(true);
    try {
      await deconnecter();
    } finally {
      setDeconnexionEnCours(false);
    }
  };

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
      <RattachementCarte nombre={enAttente} onAjoute={() => void charger()} />
      <MesColisCarte colis={mesColis} erreur={erreurListe} onReessayer={() => void charger()} />
      <KitCard title="Apparence" icon="mi:palette">
        <Text style={[t.bodySm, styles.texte]}>
          Choisissez le thème de l’application, ou suivez celui du téléphone.
        </Text>
        <SegmentedToggle options={MODES} value={mode} onChange={setMode} expand />
      </KitCard>
      <KitCard title="Compte" icon="mi:person">
        {utilisateur ? (
          <Text style={[t.bodySm, styles.texte]}>
            {utilisateur.nom} · {utilisateur.telephone}
          </Text>
        ) : null}
        <KitButton
          label="Se déconnecter"
          variant="outline"
          icon="logout"
          size="large"
          expand
          loading={deconnexionEnCours}
          onPress={() => void seDeconnecter()}
        />
      </KitCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.s4, gap: space.s4 },
  texte: { marginBottom: space.s3 },
});
