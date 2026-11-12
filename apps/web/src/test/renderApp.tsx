import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { routes } from '../app/routes';
import { SnackbarProvider } from '../components/feedback/SnackbarProvider';
import { ThemeModeProvider } from '../theme/ThemeModeProvider';

export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <ThemeModeProvider>
      <SnackbarProvider>
        <RouterProvider router={router} />
      </SnackbarProvider>
    </ThemeModeProvider>,
  );
  return { router, ...utils };
}
