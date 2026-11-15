import {
  LIBELLES_MODE,
  LIBELLES_STATUT,
  type ColisClientDto,
  type EvenementStatutClient,
  type ReportDateClientDto,
} from '@colis-follow/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErreurApi, MESSAGE_PAR_DEFAUT } from '../api/erreurs';
import { enregistrerDetail, lireDetail } from '../cache/cacheColis';
import { useReseauCoupe } from '../cache/useReseauCoupe';
import { estLivre, joursRetardAffiches, toneStatut } from '../colis/affichage';
import { lireColis, lireHistorique, lireReports } from '../colis/api';
import {
  EmptyState,
  ErrorState,
  KitCard,
  KitIconButton,
  SkeletonListTile,
  StatusBadge,
} from '../components';
import { formaterHorodatage, formaterJour, jours, libelleRetard } from '../core/dates';
import { useSession } from '../session/useSession';
import { space, useKitText, useKitTheme } from '../theme';
import { BandeauHorsLigne } from './BandeauHorsLigne';

interface Donnees {
  colis: ColisClientDto;
  historique: EvenementStatutClient[];
  reports: ReportDateClientDto[];
}

type Etat =
  | { type: 'chargement' }
  | { type: 'introuvable' }
  | { type: 'erreur'; message: string }
  /** Hors connexion sans cache de ce colis. */
  | { type: 'indisponible' }
  /** `cache` : données du cache, affichées hors connexion. `miseAJour` : heure des données. */
  | { type: 'pret'; donnees: Donnees; miseAJour: string; cache: boolean };

/**
 * Détail d'un colis rattaché (US-05) : dates prévues, retard, historique des statuts et reports
 * avec leur raison. Un colis livré n'affiche plus de retard. Hors connexion (US-10) : dernier
 * cache de ce colis pour le compte, avec un bandeau.
 */
export default function ColisDetailEcran() {
  // Lien profond mal formé : tableau ou absence ; l'API répond alors 404 (« Colis introuvable »).
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = String((Array.isArray(params.id) ? params.id[0] : params.id) ?? '');
  const router = useRouter();
  const { colors } = useKitTheme();
  const insets = useSafeAreaInsets();
  const {
    etat: etatSession,
    utilisateur,
    requeteProtegee,
    restaurer,
    compteConnecte,
  } = useSession();
  const idCompte = utilisateur?.id ?? null;
  const reseauCoupe = useReseauCoupe();
  const [etat, setEtat] = useState<Etat>({ type: 'chargement' });
  const [actualisation, setActualisation] = useState(false);
  /** Incrémentée à chaque chargement : une réponse ou une lecture du cache dépassée est ignorée. */
  const generation = useRef(0);

  /** Dernier cache de ce colis pour le compte ; sans cache, « indisponible hors connexion ». */
  const afficherCache = useCallback(
    async (depart = ++generation.current) => {
      const cache = idCompte && id ? await lireDetail(idCompte, id) : null;
      if (depart !== generation.current) return;
      if (cache) {
        setEtat({
          type: 'pret',
          donnees: cache.donnees,
          miseAJour: cache.enregistreLe,
          cache: true,
        });
      } else setEtat({ type: 'indisponible' });
    },
    [idCompte, id],
  );

  /** Charge le colis, son historique et ses reports ; l'affichage reste en place pendant l'appel. */
  const charger = useCallback(async () => {
    const depart = ++generation.current;
    if (!id) {
      setEtat({ type: 'introuvable' });
      return;
    }
    try {
      const [colis, historique, reports] = await Promise.all([
        lireColis(requeteProtegee, id),
        lireHistorique(requeteProtegee, id),
        lireReports(requeteProtegee, id),
      ]);
      if (depart !== generation.current) return;
      const donnees = { colis, historique, reports };
      setEtat({ type: 'pret', donnees, miseAJour: new Date().toISOString(), cache: false });
      // Seulement si la session du compte est encore ouverte (pas après une déconnexion).
      if (idCompte && compteConnecte() === idCompte) void enregistrerDetail(idCompte, id, donnees);
    } catch (e) {
      if (depart !== generation.current) return;
      if (e instanceof ErreurApi && e.statut === 404) setEtat({ type: 'introuvable' });
      else if (e instanceof ErreurApi && e.estInjoignable) await afficherCache(depart);
      else
        setEtat({
          type: 'erreur',
          message: e instanceof ErreurApi ? e.message : MESSAGE_PAR_DEFAUT,
        });
    }
  }, [requeteProtegee, id, idCompte, compteConnecte, afficherCache]);

  useEffect(() => {
    if (etatSession === 'connecte') void charger();
    // Ouverture sans réseau avec un compte connu : lecture seule du cache.
    else if (etatSession === 'injoignable') void afficherCache();
    // Session fermée : une réponse ou une lecture du cache encore en cours est ignorée.
    else generation.current += 1;
  }, [etatSession, charger, afficherCache]);

  const actualiser = async () => {
    setActualisation(true);
    try {
      // Session non vérifiée (ouverture hors connexion) : le colis se recharge une fois connecté.
      if (etatSession === 'injoignable') await restaurer();
      else await charger();
    } finally {
      setActualisation(false);
    }
  };

  const horsLigne =
    reseauCoupe || etatSession === 'injoignable' || (etat.type === 'pret' && etat.cache);

  const reessayer = () => {
    setEtat({ type: 'chargement' });
    void charger();
  };

  return (
    <ScrollView
      testID="colis-detail"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + space.s2, paddingBottom: insets.bottom + space.s4 },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={actualisation}
          onRefresh={() => void actualiser()}
          colors={[colors.primary]}
          tintColor={colors.primary}
          progressBackgroundColor={colors.surface}
        />
      }
    >
      <View style={styles.barre}>
        <KitIconButton
          icon="arrow-left"
          accessibilityLabel="Retour à mes colis"
          onPress={() => router.back()}
        />
      </View>
      {etat.type === 'chargement' ? (
        <View testID="detail-chargement">
          <SkeletonListTile />
          <SkeletonListTile />
          <SkeletonListTile />
        </View>
      ) : etat.type === 'introuvable' ? (
        <EmptyState
          icon="package-variant-remove"
          title="Colis introuvable"
          subtitle="Ce colis n’existe pas ou n’est pas rattaché à votre compte."
          actionLabel="Retour"
          actionIcon="arrow-left"
          onAction={() => router.back()}
        />
      ) : etat.type === 'erreur' ? (
        <ErrorState subtitle={etat.message} onRetry={reessayer} />
      ) : etat.type === 'indisponible' ? (
        <ErrorState
          title="Ce colis n’est pas disponible hors connexion"
          subtitle="Il s’affichera ici après une consultation avec une connexion."
          onRetry={reessayer}
        />
      ) : (
        <>
          {horsLigne ? <BandeauHorsLigne miseAJour={etat.miseAJour} /> : null}
          <Detail donnees={etat.donnees} />
        </>
      )}
    </ScrollView>
  );
}

function Detail({ donnees: { colis, historique, reports } }: { donnees: Donnees }) {
  const t = useKitText();
  const { kit } = useKitTheme();
  const retard = joursRetardAffiches(colis);
  const cumule = colis.retard.retardCumuleJours;
  return (
    <>
      <View style={styles.entete}>
        <Text style={[t.h3, t.mono, styles.code]} accessibilityRole="header">
          {colis.codeSuivi}
        </Text>
        <View style={styles.badges}>
          <StatusBadge
            label={LIBELLES_STATUT[colis.statut]}
            tone={toneStatut(colis.statut)}
            uppercase={false}
          />
          {retard ? (
            <StatusBadge label={libelleRetard(retard)} tone="warning" uppercase={false} />
          ) : null}
        </View>
      </View>

      <KitCard title="Colis" icon="mi:local-shipping">
        <Info libelle="Mode" valeur={LIBELLES_MODE[colis.mode]} />
        {colis.entrepriseTransitaire ? (
          <Info libelle="Transitaire" valeur={colis.entrepriseTransitaire} />
        ) : null}
        {colis.identifiantTransport ? (
          <Info
            libelle={colis.mode === 'AERIEN' ? 'Vol' : 'Navire'}
            valeur={colis.identifiantTransport}
          />
        ) : null}
      </KitCard>

      <KitCard title="Dates" icon="mi:event">
        <Info libelle="Date prévue initiale" valeur={formaterJour(colis.datePrevueInitiale)} />
        <Info libelle="Date prévue" valeur={formaterJour(colis.datePrevueCourante)} />
        {estLivre(colis) ? (
          colis.livreLe ? (
            <Info libelle="Livré le" valeur={formaterHorodatage(colis.livreLe)} />
          ) : null
        ) : (
          <Info libelle="Retard cumulé" valeur={cumule > 0 ? jours(cumule) : 'Aucun'} />
        )}
      </KitCard>

      <KitCard title="Historique" icon="mi:history">
        {historique.length === 0 ? (
          <Text style={[t.bodySm, { color: kit.textSecondary }]}>Aucun statut enregistré.</Text>
        ) : (
          historique.map((evenement, i) => (
            <View
              key={`${evenement.date}-${i}`}
              style={[styles.element, { borderColor: kit.divider }]}
            >
              <Text style={t.body}>{LIBELLES_STATUT[evenement.statut]}</Text>
              <Text style={[t.bodySm, { color: kit.textSecondary }]}>
                {formaterHorodatage(evenement.date)}
              </Text>
            </View>
          ))
        )}
      </KitCard>

      <KitCard title="Reports" icon="mi:update">
        {reports.length === 0 ? (
          <Text style={[t.bodySm, { color: kit.textSecondary }]}>Aucun report.</Text>
        ) : (
          reports.map((report, i) => (
            <View
              key={`${report.date}-${i}`}
              style={[styles.element, { borderColor: kit.divider }]}
            >
              <Text style={t.body}>
                {`${formaterJour(report.ancienneDate)} → ${formaterJour(report.nouvelleDate)}`}
              </Text>
              <Text style={t.bodySm}>{report.raison}</Text>
              <Text style={[t.bodySm, { color: kit.textSecondary }]}>
                {formaterHorodatage(report.date)}
              </Text>
            </View>
          ))
        )}
      </KitCard>
    </>
  );
}

function Info({ libelle, valeur }: { libelle: string; valeur: string }) {
  const t = useKitText();
  const { kit } = useKitTheme();
  return (
    <View style={styles.info}>
      <Text style={[t.bodySm, { color: kit.textSecondary }]}>{libelle}</Text>
      <Text style={[t.body, styles.valeur]}>{valeur}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.s4, gap: space.s4 },
  barre: { flexDirection: 'row' },
  entete: { gap: space.s2 },
  code: { flexShrink: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s2 },
  info: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.s3,
    paddingVertical: space.s1,
  },
  valeur: { flexShrink: 1, textAlign: 'right' },
  element: {
    gap: space.s1,
    paddingVertical: space.s2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
