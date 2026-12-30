import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router';
import { AccountScreen } from './AccountScreen';
import { AdminLayout } from './AdminLayout';
import { AdminNotFound } from './AdminNotFound';
import { AuditScreen } from './AuditScreen';
import { LoginScreen } from './LoginScreen';
import { MediaScreen } from './media/MediaScreen';
import { ADMIN_SCREENS } from './navigation';
import { RequireSession } from './RequireSession';
import { ScreenGuard } from './ScreenGuard';
import { OverviewScreen } from './OverviewScreen';
import { PlannedScreen } from './PlannedScreen';
import { UsersScreen } from './UsersScreen';
import { TemplatesScreen } from './website/TemplatesScreen';

/** Finished screens by address. The others say which phase builds them. */
const SCREENS: Record<string, ReactNode> = {
  templates: <TemplatesScreen />,
  media: <MediaScreen />,
  users: <UsersScreen />,
  audit: <AuditScreen />,
};

/** The whole dashboard. The website never downloads this file. */
export const adminRoutes: RouteObject[] = [
  { path: 'login', element: <LoginScreen /> },
  {
    element: <RequireSession />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <OverviewScreen /> },
          { path: 'account', element: <AccountScreen /> },
          ...ADMIN_SCREENS.filter((screen) => screen.path).map((screen) => ({
            path: screen.path,
            element: (
              <ScreenGuard screen={screen}>
                {SCREENS[screen.path] ?? <PlannedScreen screen={screen} />}
              </ScreenGuard>
            ),
          })),
          { path: '*', element: <AdminNotFound /> },
        ],
      },
    ],
  },
];
