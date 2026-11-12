import {
  LIBELLES_MODE,
  LIBELLES_STATUT,
  statutSuivant,
  type ColisDto,
  type EvenementStatut,
  type ReportDateDto,
  type Statut,
} from '@colis-follow/shared';
import { Box, Button, Link, Typography } from '@mui/material';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link as LienRouteur, useParams } from 'react-router';
import { ErreurApi } from '../api/client';
import { changerStatut, lireColis, lireHistorique, lireReports } from '../api/colis';
import { StatusBadge } from '../components/content/StatusBadge';
import { DescriptionList } from '../components/data/DescriptionList';
import { Banner } from '../components/feedback/Banner';
import { ConfirmDialog } from '../components/feedback/dialogs/ConfirmDialog';
import { useDialog } from '../components/feedback/dialogs/useDialog';
import { EmptyState } from '../components/feedback/EmptyState';
import { useSession } from '../session/useSession';
import { Chargement, ErreurChargement } from './colis/EtatChargement';
import { formaterHorodatage, formaterJour, libelleRetard } from './colis/format';
import { ReportDialog } from './colis/ReportDialog';
import { MESSAGE_CONFIRMATION_STATUT, StatutDialog, type ChoixStatut } from './colis/StatutDialog';

/**
 * Les dialogues de formulaire placent eux-mêmes le focus sur leur premier champ à l'ouverture :
 * le focus différé du kit (fin de l'animation) volerait la saisie déjà commencée dans un autre champ.
 */
const SANS_FOCUS_DIFFERE = { autoFocus: false } as const;

export const MESSAGE_COLIS_LIVRE = 'Ce colis est livré : il n’est plus modifiable.';

interface Donnees {
  colis: ColisDto;
  historique: EvenementStatut[];
  reports: ReportDateDto[];
}

type Etat =
  | { type: 'chargement' }
  | { type: 'introuvable' }
  | { type: 'erreur'; message: string }
  | { type: 'pret'; donnees: Donnees };

const messageErreur = (erreur: unknown) =>
  erreur instanceof ErreurApi ? erreur.message : 'Une erreur est survenue. Réessayez.';

export function ColisDetailPage() {
  const { id = '' } = useParams();
  const { requeteProtegee } = useSession();
  const ouvrirDialogue = useDialog();
  const [etat, setEtat] = useState<Etat>({ type: 'chargement' });
  const [alerte, setAlerte] = useState<string | null>(null);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  /** Charge le colis, ses statuts et ses reports ; `silencieux` garde l'affichage pendant l'appel. */
  const charger = useCallback(
    async (silencieux = false) => {
      if (!silencieux) setEtat({ type: 'chargement' });
      try {
        const [colis, historique, reports] = await Promise.all([
          lireColis(requeteProtegee, id),
          lireHistorique(requeteProtegee, id),
          lireReports(requeteProtegee, id),
        ]);
        setEtat({ type: 'pret', donnees: { colis, historique, reports } });
      } catch (erreur) {
        setEtat(
          erreur instanceof ErreurApi && erreur.statut === 404
            ? { type: 'introuvable' }
            : { type: 'erreur', message: messageErreur(erreur) },
        );
      }
    },
    [requeteProtegee, id],
  );

  useEffect(() => {
    void charger();
  }, [charger]);

  const recharger = () => {
    setAlerte(null);
    void charger();
  };

  const envoyerStatut = async (statut: Statut, confirmation: boolean) => {
    setAlerte(null);
    setEnvoiEnCours(true);
    try {
      await changerStatut(requeteProtegee, id, statut, confirmation);
      await charger(true);
    } catch (erreur) {
      if (!confirmation && erreur instanceof ErreurApi && erreur.champs?.confirmation) {
        // L'API exige une confirmation explicite (saut ou retour en arrière).
        const confirme = await ouvrirDialogue<boolean>((ref) => (
          <ConfirmDialog
            dialog={ref}
            data={{
              title: `Passer à « ${LIBELLES_STATUT[statut]} » ?`,
              message: MESSAGE_CONFIRMATION_STATUT,
              type: 'warning',
            }}
          />
        ));
        if (confirme) await envoyerStatut(statut, true);
      } else {
        setAlerte(messageErreur(erreur));
      }
    } finally {
      setEnvoiEnCours(false);
    }
  };

  const choisirStatut = async (actuel: Statut) => {
    const choix = await ouvrirDialogue<ChoixStatut>(
      (ref) => <StatutDialog actuel={actuel} dialog={ref} />,
      SANS_FOCUS_DIFFERE,
    );
    if (choix) await envoyerStatut(choix.statut, choix.confirmation);
  };

  const reporter = async (colis: ColisDto) => {
    const misAJour = await ouvrirDialogue<ColisDto>(
      (ref) => <ReportDialog colis={colis} dialog={ref} />,
      SANS_FOCUS_DIFFERE,
    );
    if (misAJour) {
      setAlerte(null);
      await charger(true);
    }
  };

  if (etat.type === 'chargement') {
    return (
      <Cadre>
        <Chargement variant="card" />
      </Cadre>
    );
  }
  if (etat.type === 'introuvable') {
    return (
      <Cadre>
        <EmptyState
          icon="search_off"
          title="Colis introuvable"
          subtitle="Ce colis n’existe pas ou ne fait pas partie de vos colis."
        />
        <Box sx={{ textAlign: 'center' }}>
          <Link component={LienRouteur} to="/colis">
            Retour à la liste des colis
          </Link>
        </Box>
      </Cadre>
    );
  }
  if (etat.type === 'erreur') {
    return (
      <Cadre>
        <ErreurChargement message={etat.message} onReessayer={recharger} />
      </Cadre>
    );
  }

  const { colis, historique, reports } = etat.donnees;
  const suivant = statutSuivant(colis.statut);
  const livre = colis.statut === 'LIVRE';

  return (
    <Cadre>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="h4" component="h1">
          Colis {colis.codeSuivi}
        </Typography>
        <StatusBadge label={LIBELLES_STATUT[colis.statut]} color={livre ? 'success' : 'info'} />
        {colis.retard.enRetard && (
          <StatusBadge label={libelleRetard(colis.retard.joursRetard)} color="warning" />
        )}
      </Box>

      {alerte && (
        <Banner tone="error" dismissible={false} actionLabel="Recharger" onAction={recharger}>
          {alerte}
        </Banner>
      )}

      {livre ? (
        <Banner tone="success" dismissible={false}>
          {MESSAGE_COLIS_LIVRE}
        </Banner>
      ) : (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
          {suivant && (
            <Button
              variant="contained"
              disabled={envoiEnCours}
              onClick={() => void envoyerStatut(suivant, false)}
            >
              {`Passer à : ${LIBELLES_STATUT[suivant]}`}
            </Button>
          )}
          <Button
            variant="outlined"
            disabled={envoiEnCours}
            onClick={() => void choisirStatut(colis.statut)}
          >
            Changer le statut…
          </Button>
          <Button variant="outlined" disabled={envoiEnCours} onClick={() => void reporter(colis)}>
            Reporter la date
          </Button>
        </Box>
      )}

      <DescriptionList
        columns={3}
        items={[
          { label: 'Client', value: colis.nomClient },
          { label: 'Téléphone', value: colis.telephoneClient, type: 'phone' },
          { label: 'Mode', value: LIBELLES_MODE[colis.mode] },
          {
            label: colis.mode === 'AERIEN' ? 'Numéro de vol' : 'Identifiant du navire',
            value: colis.identifiantTransport,
          },
          { label: 'Date prévue initiale', value: formaterJour(colis.datePrevueInitiale) },
          { label: 'Date prévue actuelle', value: formaterJour(colis.datePrevueCourante) },
          {
            label: 'Retard cumulé',
            value:
              colis.retard.retardCumuleJours > 0 ? `${colis.retard.retardCumuleJours} j` : 'Aucun',
          },
        ]}
      />

      <Section titre="Historique des statuts">
        <Box component="ol" sx={{ m: 0, pl: 3, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {historique.map((evenement) => (
            <li key={`${evenement.date}-${evenement.statut}`}>
              <Typography component="span" sx={{ fontWeight: 600 }}>
                {LIBELLES_STATUT[evenement.statut]}
              </Typography>
              <Typography component="span" color="text.secondary">
                {` — ${formaterHorodatage(evenement.date)}, par ${evenement.auteur.nom}`}
              </Typography>
            </li>
          ))}
        </Box>
      </Section>

      <Section titre="Reports de date">
        {reports.length === 0 ? (
          <Typography color="text.secondary">Aucun report</Typography>
        ) : (
          <Box
            component="ol"
            sx={{ m: 0, pl: 3, display: 'flex', flexDirection: 'column', gap: 1 }}
          >
            {reports.map((report) => (
              <li key={`${report.date}-${report.nouvelleDate}`}>
                <Typography component="span" sx={{ fontWeight: 600 }}>
                  {`${formaterJour(report.ancienneDate)} → ${formaterJour(report.nouvelleDate)}`}
                </Typography>
                <Typography component="span">{` : ${report.raison}`}</Typography>
                <Typography component="span" color="text.secondary">
                  {` — ${formaterHorodatage(report.date)}, par ${report.auteur.nom}`}
                </Typography>
              </li>
            ))}
          </Box>
        )}
      </Section>
    </Cadre>
  );
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}>
      {children}
    </Box>
  );
}

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="h6" component="h2">
        {titre}
      </Typography>
      {children}
    </Box>
  );
}
