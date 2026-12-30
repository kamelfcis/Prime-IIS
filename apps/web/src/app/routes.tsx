import { DEFAULT_LANGUAGE } from '@prime/shared';
import { Navigate, type RouteObject } from 'react-router';
import { ErrorPage } from '../pages/ErrorPage';
import { HomePage } from '../pages/HomePage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { PrivacyPage } from '../pages/PrivacyPage';
import { SiteLayout } from '../site/SiteLayout';

// The component gallery is for us. Production builds leave it out.
const withGallery = import.meta.env.DEV || import.meta.env.MODE === 'gallery';

const galleryRoutes: RouteObject[] = withGallery
  ? [
      {
        path: 'gallery/:lang',
        lazy: async () => ({ Component: (await import('../gallery/Gallery')).Gallery }),
      },
    ]
  : [];

export const routes: RouteObject[] = [
  {
    errorElement: <ErrorPage />,
    HydrateFallback: () => null,
    children: [
      { index: true, element: <Navigate to={`/${DEFAULT_LANGUAGE}`} replace /> },
      ...galleryRoutes,
      {
        path: 'admin/*',
        // Loaded only when someone opens the dashboard
        lazy: async () => ({ Component: (await import('../admin/AdminApp')).AdminApp }),
      },
      {
        path: 'card/:slug',
        // The website does not need it, and the card does not need the website
        lazy: async () => ({ Component: (await import('../pages/CardPage')).CardPage }),
      },
      {
        path: 'document/:token',
        lazy: async () => ({ Component: (await import('../pages/DocumentPage')).DocumentPage }),
      },
      {
        path: ':lang',
        element: <SiteLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'privacy', element: <PrivacyPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
