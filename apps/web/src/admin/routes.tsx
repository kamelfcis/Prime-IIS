import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router';
import { AccountScreen } from './AccountScreen';
import { AdminLayout } from './AdminLayout';
import { AdminNotFound } from './AdminNotFound';
import { AuditScreen } from './AuditScreen';
import { CardsScreen } from './cards/CardsScreen';
import { ContentScreen } from './content/ContentScreen';
import { BrandsScreen, ProductsScreen, ServicesScreen } from './content/item-screens';
import { SettingsScreen } from './content/SettingsScreen';
import { UnsavedGuard } from './content/unsaved';
import { LoginScreen } from './LoginScreen';
import { MediaScreen } from './media/MediaScreen';
import { ADMIN_SCREENS } from './navigation';
import { ProfileRequestsScreen } from './profile/ProfileRequestsScreen';
import { ProfileScreen } from './profile/ProfileScreen';
import { RequireSession } from './RequireSession';
import { QuotationsScreen } from './sales/QuotationsScreen';
import { RequestsScreen } from './sales/RequestsScreen';
import { ScreenGuard } from './ScreenGuard';
import { OverviewScreen } from './OverviewScreen';
import { PlannedScreen } from './PlannedScreen';
import { UsersScreen } from './UsersScreen';
import { TemplatesScreen } from './website/TemplatesScreen';

/** Finished screens by address. The others say which phase builds them. */
const SCREENS: Record<string, ReactNode> = {
  requests: <RequestsScreen />,
  'profile-requests': <ProfileRequestsScreen />,
  profile: <ProfileScreen />,
  cards: <CardsScreen />,
  quotations: <QuotationsScreen />,
  content: <ContentScreen />,
  templates: <TemplatesScreen />,
  services: <ServicesScreen />,
  products: <ProductsScreen />,
  brands: <BrandsScreen />,
  media: <MediaScreen />,
  users: <UsersScreen />,
  audit: <AuditScreen />,
  settings: <SettingsScreen />,
};

/** The whole dashboard. The website never downloads this file. */
export const adminRoutes: RouteObject[] = [
  { path: 'login', element: <LoginScreen /> },
  {
    element: <RequireSession />,
    children: [
      {
        element: (
          <UnsavedGuard>
            <AdminLayout />
          </UnsavedGuard>
        ),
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
