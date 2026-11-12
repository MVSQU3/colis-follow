import { createBrowserRouter, RouterProvider } from 'react-router';
import { SnackbarProvider } from '../components/feedback/SnackbarProvider';
import { SessionProvider } from '../session/SessionProvider';
import { ThemeModeProvider } from '../theme/ThemeModeProvider';
import { routes } from './routes';

const router = createBrowserRouter(routes);

export function App() {
  return (
    <ThemeModeProvider>
      <SnackbarProvider>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </SnackbarProvider>
    </ThemeModeProvider>
  );
}
