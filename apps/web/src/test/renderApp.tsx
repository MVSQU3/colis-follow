import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../app/routes';
import { SnackbarProvider } from '../components/feedback/SnackbarProvider';
import { SessionProvider } from '../session/SessionProvider';
import { ThemeModeProvider } from '../theme/ThemeModeProvider';

export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <ThemeModeProvider>
      <SnackbarProvider>
        <SessionProvider>
          <RouterProvider router={router} />
        </SessionProvider>
      </SnackbarProvider>
    </ThemeModeProvider>,
  );
  return { router, ...utils };
}
