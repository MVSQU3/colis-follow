import type { ColisClientDto } from '@colis-follow/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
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
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [erreurListe, setErreurListe] = useState<string | null>(null);
  const [actualisation, setActualisation] = useState(false);
  const [chargementSuite, setChargementSuite] = useState(false);
  /** Incrémentée à chaque rechargement : une page suivante demandée avant est ignorée. */
  const generation = useRef(0);

  /** Recharge le nombre de colis en attente et la première page de la liste. */
  const charger = useCallback(async () => {
    generation.current += 1;
    setErreurListe(null);
    const [nombre, premiere] = await Promise.allSettled([
      compterEnAttente(requeteProtegee),
      listerMesColis(requeteProtegee, 1),
    ]);
    if (nombre.status === 'fulfilled') setEnAttente(nombre.value);
    if (premiere.status === 'fulfilled') {
      setMesColis(premiere.value.elements);
      setTotal(premiere.value.total);
      setPage(1);
    } else setErreurListe(messageErreur(premiere.reason));
  }, [requeteProtegee]);

  useEffect(() => {
    if (etat === 'connecte') void charger();
  }, [etat, charger]);

  const actualiser = async () => {
    setActualisation(true);
    try {
      await charger();
    } finally {
      setActualisation(false);
    }
  };

  /** Ajoute la page suivante à la liste, sans doublon si un colis a été rattaché entre-temps. */
  const voirPlus = async () => {
    const depart = generation.current;
    setChargementSuite(true);
    try {
      const suivante = await listerMesColis(requeteProtegee, page + 1);
      if (depart !== generation.current) return;
      setMesColis((actuels) => {
        const deja = new Set((actuels ?? []).map((c) => c.id));
        return [...(actuels ?? []), ...suivante.elements.filter((c) => !deja.has(c.id))];
      });
      setTotal(suivante.total);
      setPage(page + 1);
    } catch (e) {
      if (depart === generation.current) setErreurListe(messageErreur(e));
    } finally {
      setChargementSuite(false);
    }
  };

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
      refreshControl={
        <RefreshControl
          refreshing={actualisation}
          onRefresh={() => void actualiser()}
          colors={[colors.primary]}
          tintColor={colors.primary}
          progressBackgroundColor={colors.surface}
        />
      }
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
      <MesColisCarte
        colis={mesColis}
        total={total}
        erreur={erreurListe}
        onReessayer={() => void charger()}
        onVoirPlus={() => void voirPlus()}
        chargementSuite={chargementSuite || actualisation}
      />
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

const messageErreur = (e: unknown) => (e instanceof ErreurApi ? e.message : MESSAGE_PAR_DEFAUT);

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.s4, gap: space.s4 },
  texte: { marginBottom: space.s3 },
});
