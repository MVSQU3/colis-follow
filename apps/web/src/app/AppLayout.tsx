import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { DialogProvider } from '../components/feedback/dialogs/DialogProvider';
import { NavShell } from '../components/layout/NavShell';
import { RouteFallback } from '../components/layout/RouteFallback';
import { ThemePicker } from '../components/ui/ThemePicker';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { NAV_TRANSITAIRE } from './navigation';

/** Cadre des pages de l'espace transitaire : navigation, barre du haut (thème) et contenu. */
export function AppLayout() {
  return (
    <DialogProvider>
      <NavShell
        config={NAV_TRANSITAIRE}
        actions={
          <>
            <ThemeToggle />
            <ThemePicker />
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
