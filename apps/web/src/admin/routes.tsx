import type { RouteObject } from 'react-router';
import { AdminLayout } from './AdminLayout';
import { AdminNotFound } from './AdminNotFound';
import { ADMIN_SCREENS } from './navigation';
import { OverviewScreen } from './OverviewScreen';
import { PlannedScreen } from './PlannedScreen';

/** The whole dashboard. The website never downloads this file. */
export const adminRoutes: RouteObject[] = [
  {
    element: <AdminLayout />,
    children: [
      { index: true, element: <OverviewScreen /> },
      ...ADMIN_SCREENS.filter((screen) => screen.path).map((screen) => ({
        path: screen.path,
        element: <PlannedScreen screen={screen} />,
      })),
      { path: '*', element: <AdminNotFound /> },
    ],
  },
];
