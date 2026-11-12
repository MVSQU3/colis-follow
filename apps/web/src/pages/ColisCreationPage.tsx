import {
  erreursParChamp,
  estDatePassee,
  jourUtc,
  LIBELLES_MODE,
  LONGUEUR_MAX_IDENTIFIANT_TRANSPORT,
  MESSAGE_DATE_PASSEE,
  MODES,
  schemaCreationColis,
  type ColisDto,
  type Mode,
} from '@colis-follow/shared';
import {
  Box,
  Button,
  FormControl,
  FormControlLabel,
  FormHelperText,
  FormLabel,
  Paper,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from '@mui/material';
import { useState, type FormEvent } from 'react';
import { Link as LienRouteur } from 'react-router';
import { creerColis } from '../api/colis';
import { Banner } from '../components/feedback/Banner';
import { useSnackbar } from '../components/feedback/useSnackbar';
import { MaterialIcon } from '../components/ui/MaterialIcon';
import { useSession } from '../session/useSession';
import { FONTS } from '../theme/tokens';
import { erreursDepuisApi, type ErreursFormulaire } from './erreursFormulaire';

const SANS_ERREUR: ErreursFormulaire = { champs: {}, alerte: null };

interface Valeurs {
  nomClient: string;
  telephoneClient: string;
  mode: Mode;
  identifiantTransport: string;
  datePrevue: string;
}

const VIDE: Valeurs = {
  nomClient: '',
  telephoneClient: '',
  mode: 'MARITIME',
  identifiantTransport: '',
  datePrevue: '',
};

const LIBELLE_IDENTIFIANT: Record<Mode, string> = {
  AERIEN: 'N° de vol',
  MARITIME: 'Navire (MMSI ou nom)',
};

/** Création d'un colis par le transitaire, puis affichage du code de suivi à transmettre (US-02). */
export function ColisCreationPage() {
  const { requeteProtegee } = useSession();
  const [valeurs, setValeurs] = useState<Valeurs>(VIDE);
  const [erreurs, setErreurs] = useState<ErreursFormulaire>(SANS_ERREUR);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [cree, setCree] = useState<ColisDto | null>(null);

  const modifier = <K extends keyof Valeurs>(nom: K, valeur: Valeurs[K]) =>
    setValeurs((v) => ({ ...v, [nom]: valeur }));

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const entree = schemaCreationColis.safeParse(valeurs);
    const champs = entree.success ? {} : erreursParChamp(entree.error);
    if (!champs.datePrevue && valeurs.datePrevue && estDatePassee(valeurs.datePrevue)) {
      champs.datePrevue = MESSAGE_DATE_PASSEE;
    }
    if (!entree.success || Object.keys(champs).length > 0) {
      setErreurs({ champs, alerte: null });
      return;
    }
    setErreurs(SANS_ERREUR);
    setEnvoiEnCours(true);
    try {
      setCree(await creerColis(requeteProtegee, entree.data));
    } catch (erreur) {
      setErreurs(erreursDepuisApi(erreur));
    } finally {
      setEnvoiEnCours(false);
    }
  };

  const recommencer = () => {
    setValeurs(VIDE);
    setErreurs(SANS_ERREUR);
    setCree(null);
  };

  const champTexte = (nom: 'nomClient' | 'telephoneClient' | 'identifiantTransport') => ({
    id: `creation-${nom}`,
    value: valeurs[nom],
    onChange: (e: { target: { value: string } }) => modifier(nom, e.target.value),
    error: Boolean(erreurs.champs[nom]),
  });

  return (
    <Box
      component="section"
      sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 }, maxWidth: 640 }}
    >
      <Typography variant="h4" component="h1">
        Nouveau colis
      </Typography>

      {cree ? (
        <ColisCree colis={cree} onRecommencer={recommencer} />
      ) : (
        <Box
          component="form"
          noValidate
          onSubmit={soumettre}
          sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
        >
          {erreurs.alerte && (
            <Banner tone="error" compact dismissible={false}>
              {erreurs.alerte}
            </Banner>
          )}
          <TextField
            {...champTexte('nomClient')}
            label="Nom du client"
            autoComplete="off"
            helperText={erreurs.champs.nomClient}
          />
          <TextField
            {...champTexte('telephoneClient')}
            label="Téléphone du client"
            type="tel"
            autoComplete="off"
            helperText={
              erreurs.champs.telephoneClient ??
              'Format international (ex. +225…). Sans indicatif : Côte d’Ivoire.'
            }
          />
          <FormControl error={Boolean(erreurs.champs.mode)}>
            <FormLabel id="creation-mode-libelle">Mode</FormLabel>
            <RadioGroup
              row
              aria-labelledby="creation-mode-libelle"
              aria-describedby={erreurs.champs.mode ? 'creation-mode-erreur' : undefined}
              value={valeurs.mode}
              onChange={(e) => modifier('mode', e.target.value as Mode)}
            >
              {MODES.map((m) => (
                <FormControlLabel key={m} value={m} control={<Radio />} label={LIBELLES_MODE[m]} />
              ))}
            </RadioGroup>
            {erreurs.champs.mode && (
              <FormHelperText id="creation-mode-erreur">{erreurs.champs.mode}</FormHelperText>
            )}
          </FormControl>
          <TextField
            {...champTexte('identifiantTransport')}
            label={LIBELLE_IDENTIFIANT[valeurs.mode]}
            autoComplete="off"
            helperText={erreurs.champs.identifiantTransport ?? 'Facultatif : modifiable plus tard.'}
            slotProps={{ htmlInput: { maxLength: LONGUEUR_MAX_IDENTIFIANT_TRANSPORT } }}
          />
          <TextField
            id="creation-datePrevue"
            type="date"
            label="Date prévue"
            value={valeurs.datePrevue}
            onChange={(e) => modifier('datePrevue', e.target.value)}
            error={Boolean(erreurs.champs.datePrevue)}
            helperText={erreurs.champs.datePrevue}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: jourUtc(new Date()) } }}
          />
          <Box>
            <Button type="submit" variant="contained" disabled={envoiEnCours}>
              Créer le colis
            </Button>
          </Box>
        </Box>
      )}
    </Box>
  );
}

function ColisCree({ colis, onRecommencer }: { colis: ColisDto; onRecommencer: () => void }) {
  const snack = useSnackbar();

  const copier = async () => {
    try {
      if (!navigator.clipboard) throw new Error('Presse-papiers indisponible');
      await navigator.clipboard.writeText(colis.codeSuivi);
      snack('Code de suivi copié', { action: '', duration: 1500 });
    } catch {
      snack('Copie impossible : sélectionnez le code.', { action: '', duration: 3000 });
    }
  };

  return (
    <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 3 }}>
      <Typography variant="h6" component="h2">
        Colis créé
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Communiquez ce code de suivi à {colis.nomClient} : il le saisira dans l’application pour
        suivre son colis.
      </Typography>
      <Typography
        variant="h4"
        component="p"
        sx={{ fontFamily: FONTS.mono, letterSpacing: '0.1em', userSelect: 'all' }}
      >
        {colis.codeSuivi}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        <Button
          variant="contained"
          onClick={() => void copier()}
          startIcon={<MaterialIcon name="content_copy" size={18} />}
        >
          Copier le code
        </Button>
        <Button variant="outlined" component={LienRouteur} to={`/colis/${colis.id}`}>
          Voir le colis
        </Button>
        <Button onClick={onRecommencer}>Créer un autre colis</Button>
      </Box>
    </Paper>
  );
}
