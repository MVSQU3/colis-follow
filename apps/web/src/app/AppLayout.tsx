import { Button, Typography } from '@mui/material';
import { Suspense } from 'react';
import { Outlet, useNavigate } from 'react-router';
import { DialogProvider } from '../components/feedback/dialogs/DialogProvider';
import { useSnackbar } from '../components/feedback/useSnackbar';
import { NavShell } from '../components/layout/NavShell';
import { RouteFallback } from '../components/layout/RouteFallback';
import { MaterialIcon } from '../components/ui/MaterialIcon';
import { ThemePicker } from '../components/ui/ThemePicker';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { useSession } from '../session/useSession';
import { NAV_TRANSITAIRE } from './navigation';

/** Cadre des pages de l'espace transitaire : navigation, barre du haut et contenu. */
export function AppLayout() {
  const { utilisateur, deconnecter } = useSession();
  const navigate = useNavigate();
  const snackbar = useSnackbar();

  const seDeconnecter = async () => {
    try {
      await deconnecter();
    } catch {
      snackbar(
        'Déconnexion non confirmée par le serveur : elle sera terminée automatiquement à la prochaine ouverture de colis-follow sur ce navigateur.',
        { duration: 8000 },
      );
    }
    void navigate('/connexion', { replace: true });
  };

  return (
    <DialogProvider>
      <NavShell
        config={NAV_TRANSITAIRE}
        actions={
          <>
            {utilisateur && (
              <Typography variant="body2" sx={{ display: { xs: 'none', sm: 'block' } }}>
                {utilisateur.nom}
              </Typography>
            )}
            <ThemeToggle />
            <ThemePicker />
            <Button
              color="inherit"
              startIcon={<MaterialIcon name="logout" size={18} />}
              onClick={() => void seDeconnecter()}
            >
              Se déconnecter
            </Button>
          </>
        }
      >
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </NavShell>
    </DialogProvider>
  );
}
