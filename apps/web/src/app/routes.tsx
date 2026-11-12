import type { RouteObject } from 'react-router';
import { AccueilPage } from '../pages/AccueilPage';
import { AppLayout } from './AppLayout';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    children: [{ index: true, element: <AccueilPage /> }],
  },
];
