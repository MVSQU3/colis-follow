import type { ColisClientDto } from '@colis-follow/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MESSAGE_INJOIGNABLE, MESSAGE_PAR_DEFAUT, ErreurApi } from '../api/erreurs';
import { enregistrerListe, lireListe } from '../cache/cacheColis';
import { useReseauCoupe } from '../cache/useReseauCoupe';
import { compterEnAttente, listerMesColis } from '../colis/api';
import { KitButton, KitCard, PageHeader, SegmentedToggle, type SegmentOption } from '../components';
import { useSession } from '../session/useSession';
import { useThemeStore, type ModePreference } from '../store/themeStore';
import { space, useKitText, useKitTheme } from '../theme';
import { BandeauHorsLigne } from './BandeauHorsLigne';
import { MesColisCarte } from './MesColisCarte';
import { RattachementCarte } from './RattachementCarte';

const MODES: SegmentOption<ModePreference>[] = [
  { value: 'light', label: 'Clair', icon: 'mi:light-mode' },
  { value: 'dark', label: 'Sombre', icon: 'mi:dark-mode' },
  { value: 'system', label: 'Système', icon: 'mi:brightness-auto' },
];

/**
 * Accueil du client connecté : rattachement d'un colis par code (ADR 0003), colis suivis,
 * apparence et déconnexion. Le retour à la connexion est fait par le layout `(protege)`.
 * Hors connexion (US-10) : liste du dernier cache du compte, bandeau, aucune écriture.
 */
export default function AccueilEcran() {
  const { colors } = useKitTheme();
  const t = useKitText();
  const insets = useSafeAreaInsets();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const { etat, utilisateur, deconnecter, requeteProtegee, restaurer, compteConnecte } =
    useSession();
  const idCompte = utilisateur?.id ?? null;
  /** N'écrit le cache que si la session du compte est encore ouverte à l'arrivée de la réponse. */
  const memoriser = useCallback(
    (elements: ColisClientDto[], nombreTotal: number) => {
      if (idCompte && compteConnecte() === idCompte) {
        void enregistrerListe(idCompte, { elements, total: nombreTotal });
      }
    },
    [idCompte, compteConnecte],
  );
  const reseauCoupe = useReseauCoupe();
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);
  const [enAttente, setEnAttente] = useState<number | null>(null);
  const [mesColis, setMesColis] = useState<ColisClientDto[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [erreurListe, setErreurListe] = useState<string | null>(null);
  const [actualisation, setActualisation] = useState(false);
  const [chargementSuite, setChargementSuite] = useState(false);
  /** Heure des données affichées (réponse reçue ou cache), pour le bandeau hors connexion. */
  const [miseAJour, setMiseAJour] = useState<string | null>(null);
  /** Dernière requête de la liste échouée faute de réseau (réseau faible, serveur injoignable). */
  const [echecReseau, setEchecReseau] = useState(false);
  /** Incrémentée à chaque rechargement : une page suivante demandée avant est ignorée. */
  const generation = useRef(0);

  const horsLigne = reseauCoupe || echecReseau || etat === 'injoignable';

  /**
   * Affiche le dernier cache du compte ; sans cache, le message d'injoignabilité. Ignoré si un
   * autre chargement a commencé pendant la lecture (il ne doit pas écraser une liste fraîche).
   */
  const afficherCache = useCallback(
    async (depart = ++generation.current) => {
      const cache = idCompte ? await lireListe(idCompte) : null;
      if (depart !== generation.current) return;
      if (!cache) {
        setErreurListe(MESSAGE_INJOIGNABLE);
        return;
      }
      setMesColis(cache.donnees.elements);
      setTotal(cache.donnees.total);
      setMiseAJour(cache.enregistreLe);
      setErreurListe(null);
    },
    [idCompte],
  );

  /** Recharge le nombre de colis en attente et la première page de la liste. */
  const charger = useCallback(async () => {
    generation.current += 1;
    const depart = generation.current;
    setErreurListe(null);
    const [nombre, premiere] = await Promise.allSettled([
      compterEnAttente(requeteProtegee),
      listerMesColis(requeteProtegee, 1),
    ]);
    if (depart !== generation.current) return;
    if (nombre.status === 'fulfilled') setEnAttente(nombre.value);
    if (premiere.status === 'fulfilled') {
      const { elements, total: nouveauTotal } = premiere.value;
      setMesColis(elements);
      setTotal(nouveauTotal);
      setPage(1);
      setMiseAJour(new Date().toISOString());
      setEchecReseau(false);
      memoriser(elements, nouveauTotal);
    } else if (estInjoignable(premiere.reason)) {
      setEchecReseau(true);
      await afficherCache(depart);
    } else setErreurListe(messageErreur(premiere.reason));
  }, [requeteProtegee, memoriser, afficherCache]);

  useEffect(() => {
    if (etat === 'connecte') void charger();
    // Ouverture sans réseau avec un compte connu : lecture seule du cache.
    else if (etat === 'injoignable') void afficherCache();
    // Session fermée : une réponse ou une lecture du cache encore en cours est ignorée.
    else generation.current += 1;
  }, [etat, charger, afficherCache]);

  /** Retour du réseau après un échec : nouvel essai (session à vérifier si besoin). */
  const precedentCoupe = useRef(reseauCoupe);
  useEffect(() => {
    const revenu = precedentCoupe.current && !reseauCoupe;
    precedentCoupe.current = reseauCoupe;
    if (!revenu) return;
    if (etat === 'injoignable') void restaurer();
    else if (etat === 'connecte' && echecReseau) void charger();
  }, [reseauCoupe, etat, echecReseau, restaurer, charger]);

  const actualiser = async () => {
    setActualisation(true);
    try {
      // Session non vérifiée (ouverture hors connexion) : la liste se recharge une fois connecté.
      if (etat === 'injoignable') await restaurer();
      else await charger();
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
      const actuels = mesColis ?? [];
      const deja = new Set(actuels.map((c) => c.id));
      const cumul = [...actuels, ...suivante.elements.filter((c) => !deja.has(c.id))];
      setMesColis(cumul);
      setTotal(suivante.total);
      setPage(page + 1);
      setMiseAJour(new Date().toISOString());
      memoriser(cumul, suivante.total);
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
      {horsLigne && mesColis !== null && miseAJour ? (
        <BandeauHorsLigne miseAJour={miseAJour} />
      ) : null}
      <RattachementCarte nombre={enAttente} onAjoute={() => void charger()} horsLigne={horsLigne} />
      <MesColisCarte
        colis={mesColis}
        total={total}
        erreur={erreurListe}
        onReessayer={() => void charger()}
        onVoirPlus={() => void voirPlus()}
        chargementSuite={chargementSuite || actualisation}
        horsLigne={horsLigne}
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
const estInjoignable = (e: unknown) => e instanceof ErreurApi && e.estInjoignable;

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.s4, gap: space.s4 },
  texte: { marginBottom: space.s3 },
});
