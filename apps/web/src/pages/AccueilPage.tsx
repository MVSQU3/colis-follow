import { Box, Button, Typography } from '@mui/material';
import { useNavigate } from 'react-router';
import { MaterialIcon } from '../components/ui/MaterialIcon';

/** Page d'accueil de l'espace transitaire (exemple du thème et du layout du kit). */
export function AccueilPage() {
  const naviguer = useNavigate();
  return (
    <Box
      component="section"
      sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 3, maxWidth: 720 }}
    >
      <Typography variant="h4" component="h1">
        Espace transitaire
      </Typography>
      <Typography variant="body1" color="text.secondary">
        Suivez vos colis aériens et maritimes de la Chine vers l’Afrique de l’Ouest.
      </Typography>
      <Box>
        <Button
          variant="contained"
          onClick={() => void naviguer('/colis')}
          startIcon={<MaterialIcon name="arrow_forward" size={18} />}
        >
          Commencer
        </Button>
      </Box>
    </Box>
  );
}
