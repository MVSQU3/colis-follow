import {
  erreursParChamp,
  jourUtc,
  LONGUEUR_MAX_RAISON_REPORT,
  schemaReportDate,
  type ColisDto,
} from '@colis-follow/shared';
import { Box, Button, TextField } from '@mui/material';
import { useState, type FormEvent } from 'react';
import { reporterDate } from '../../api/colis';
import { Banner } from '../../components/feedback/Banner';
import type { DialogRef } from '../../components/feedback/dialogs/dialogContext';
import { useSession } from '../../session/useSession';
import { erreursDepuisApi, type ErreursFormulaire } from '../erreursFormulaire';
import { formaterJour } from './format';

const SANS_ERREUR: ErreursFormulaire = { champs: {}, alerte: null };

/** Report (ou avance) de la date prévue avec une raison obligatoire (US-04). */
export function ReportDialog({ colis, dialog }: { colis: ColisDto; dialog: DialogRef<ColisDto> }) {
  const { requeteProtegee } = useSession();
  const [nouvelleDate, setNouvelleDate] = useState('');
  const [raison, setRaison] = useState('');
  const [erreurs, setErreurs] = useState<ErreursFormulaire>(SANS_ERREUR);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const entree = schemaReportDate.safeParse({ nouvelleDate, raison });
    if (!entree.success) {
      setErreurs({ champs: erreursParChamp(entree.error), alerte: null });
      return;
    }
    setErreurs(SANS_ERREUR);
    setEnvoiEnCours(true);
    try {
      dialog.close(await reporterDate(requeteProtegee, colis.id, entree.data));
    } catch (erreur) {
      setErreurs(erreursDepuisApi(erreur));
      setEnvoiEnCours(false);
    }
  };

  return (
    <Box component="form" noValidate onSubmit={soumettre}>
      <h2 className="mat-mdc-dialog-title">Reporter la date prévue</h2>
      <div className="mat-mdc-dialog-content">
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {erreurs.alerte && (
            <Banner tone="error" compact dismissible={false}>
              {erreurs.alerte}
            </Banner>
          )}
          <TextField
            id="report-nouvelle-date"
            autoFocus
            type="date"
            label="Nouvelle date"
            value={nouvelleDate}
            onChange={(e) => setNouvelleDate(e.target.value)}
            error={Boolean(erreurs.champs.nouvelleDate)}
            helperText={
              erreurs.champs.nouvelleDate ??
              `Date prévue actuelle : ${formaterJour(colis.datePrevueCourante)}`
            }
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: jourUtc(new Date()) } }}
          />
          <TextField
            id="report-raison"
            label="Raison"
            multiline
            minRows={2}
            value={raison}
            onChange={(e) => setRaison(e.target.value)}
            error={Boolean(erreurs.champs.raison)}
            helperText={erreurs.champs.raison ?? 'Visible par le client.'}
            slotProps={{ htmlInput: { maxLength: LONGUEUR_MAX_RAISON_REPORT } }}
          />
        </Box>
      </div>
      <div className="mat-mdc-dialog-actions">
        <Button onClick={() => dialog.close()} disabled={envoiEnCours}>
          Annuler
        </Button>
        <Button type="submit" className="kit-raised" disabled={envoiEnCours}>
          Reporter
        </Button>
      </div>
    </Box>
  );
}
