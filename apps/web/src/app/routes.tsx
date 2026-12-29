import { DEFAULT_LANGUAGE } from '@prime/shared';
import { Navigate, type RouteObject } from 'react-router';
import { ErrorPage } from '../pages/ErrorPage';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { LanguageLayout } from './LanguageLayout';

export const routes: RouteObject[] = [
  {
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <Navigate to={`/${DEFAULT_LANGUAGE}`} replace /> },
      {
        path: 'admin',
        // Loaded only when someone opens the dashboard
        lazy: async () => ({ Component: (await import('../pages/AdminPage')).AdminPage }),
        HydrateFallback: () => null,
      },
      {
        path: ':lang',
        element: <LanguageLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];
