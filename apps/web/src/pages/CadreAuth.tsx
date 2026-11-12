import { Box, Button, Link, Typography } from '@mui/material';
import type { FormEvent, ReactNode } from 'react';
import { Link as LienRouteur } from 'react-router';
import { Banner } from '../components/feedback/Banner';

/** Cadre commun des formulaires de connexion et d'inscription. */
export function CadreAuth({
  titre,
  sousTitre,
  libelleEnvoi,
  envoiEnCours,
  alerte,
  onFermerAlerte,
  onEnvoyer,
  lien,
  children,
}: {
  titre: string;
  sousTitre: string;
  libelleEnvoi: string;
  envoiEnCours: boolean;
  alerte: string | null;
  onFermerAlerte: () => void;
  onEnvoyer: () => void;
  lien: { texte: string; libelle: string; vers: string };
  children: ReactNode;
}) {
  const envoyer = (evenement: FormEvent) => {
    evenement.preventDefault();
    onEnvoyer();
  };
  return (
    <Box
      component="section"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        p: 3,
        width: '100%',
        maxWidth: 440,
        mx: 'auto',
      }}
    >
      <Box>
        <Typography variant="h4" component="h1">
          {titre}
        </Typography>
        <Typography variant="body1" color="text.secondary">
          {sousTitre}
        </Typography>
      </Box>
      {alerte && (
        <Banner tone="error" compact onClose={onFermerAlerte}>
          {alerte}
        </Banner>
      )}
      <Box
        component="form"
        noValidate
        onSubmit={envoyer}
        sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}
      >
        {children}
        <Button type="submit" variant="contained" size="large" disabled={envoiEnCours}>
          {libelleEnvoi}
        </Button>
      </Box>
      <Typography variant="body2" color="text.secondary">
        {lien.texte}{' '}
        <Link component={LienRouteur} to={lien.vers}>
          {lien.libelle}
        </Link>
      </Typography>
    </Box>
  );
}
