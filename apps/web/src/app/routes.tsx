import type { RouteObject } from 'react-router';
import { StandaloneLayout } from '../components/layout/StandaloneLayout';
import { AccueilPage } from '../pages/AccueilPage';
import { ColisCreationPage } from '../pages/ColisCreationPage';
import { ColisDetailPage } from '../pages/ColisDetailPage';
import { ColisListePage } from '../pages/ColisListePage';
import { ConnexionPage } from '../pages/ConnexionPage';
import { InscriptionPage } from '../pages/InscriptionPage';
import { RouteProtegee } from '../session/RouteProtegee';
import { AppLayout } from './AppLayout';

export const routes: RouteObject[] = [
  {
    element: <StandaloneLayout />,
    children: [
      { path: '/connexion', element: <ConnexionPage /> },
      { path: '/inscription', element: <InscriptionPage /> },
    ],
  },
  {
    path: '/',
    element: (
      <RouteProtegee>
        <AppLayout />
      </RouteProtegee>
    ),
    children: [
      { index: true, element: <AccueilPage /> },
      { path: 'colis', element: <ColisListePage /> },
      { path: 'colis/nouveau', element: <ColisCreationPage /> },
      { path: 'colis/:id', element: <ColisDetailPage /> },
    ],
  },
];
