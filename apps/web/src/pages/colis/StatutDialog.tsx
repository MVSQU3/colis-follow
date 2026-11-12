import { exigeConfirmation, LIBELLES_STATUT, STATUTS, type Statut } from '@colis-follow/shared';
import { Button, TextField } from '@mui/material';
import { useState } from 'react';
import type { DialogRef } from '../../components/feedback/dialogs/dialogContext';
import { MaterialIcon } from '../../components/ui/MaterialIcon';

export interface ChoixStatut {
  statut: Statut;
  confirmation: boolean;
}

export const MESSAGE_CONFIRMATION_STATUT =
  'Ce changement saute un statut ou revient en arrière. Le client verra ce nouveau statut.';

/**
 * Choix libre du statut. Un saut ou un retour en arrière passe par une étape de confirmation
 * explicite dans le même dialogue (US-03).
 */
export function StatutDialog({
  actuel,
  dialog,
}: {
  actuel: Statut;
  dialog: DialogRef<ChoixStatut>;
}) {
  const choix = STATUTS.filter((s) => s !== actuel);
  const [statut, setStatut] = useState<Statut>(choix[0]!);
  const [aConfirmer, setAConfirmer] = useState(false);

  if (aConfirmer) {
    return (
      <>
        <h2 className="mat-mdc-dialog-title">
          <MaterialIcon
            name="help_outline"
            style={{ verticalAlign: 'middle', marginRight: 8, color: 'var(--tone-warning-icon)' }}
          />
          Passer à « {LIBELLES_STATUT[statut]} » ?
        </h2>
        <div className="mat-mdc-dialog-content">
          <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            {MESSAGE_CONFIRMATION_STATUT}
          </p>
        </div>
        <div className="mat-mdc-dialog-actions">
          <Button onClick={() => dialog.close()}>Annuler</Button>
          <Button
            className="kit-raised"
            onClick={() => dialog.close({ statut, confirmation: true })}
          >
            Confirmer
          </Button>
        </div>
      </>
    );
  }

  const valider = () => {
    if (exigeConfirmation(actuel, statut)) setAConfirmer(true);
    else dialog.close({ statut, confirmation: false });
  };

  return (
    <>
      <h2 className="mat-mdc-dialog-title">Changer le statut</h2>
      <div className="mat-mdc-dialog-content">
        <TextField
          id="nouveau-statut"
          autoFocus
          select
          fullWidth
          label="Nouveau statut"
          value={statut}
          onChange={(e) => setStatut(e.target.value as Statut)}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
          sx={{ mt: 1 }}
        >
          {choix.map((s) => (
            <option key={s} value={s}>
              {LIBELLES_STATUT[s]}
            </option>
          ))}
        </TextField>
      </div>
      <div className="mat-mdc-dialog-actions">
        <Button onClick={() => dialog.close()}>Annuler</Button>
        <Button className="kit-raised" onClick={valider}>
          Valider
        </Button>
      </div>
    </>
  );
}
