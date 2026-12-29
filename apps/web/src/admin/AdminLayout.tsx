import { Button, cn, Drawer, Toaster, UiProvider, useMediaQuery } from '@prime/design-system';
import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, Outlet, ScrollRestoration } from 'react-router';
import logo from '../assets/PRIME-IIS_horizontal_reversed.svg';
import symbol from '../assets/PRIME-IIS_symbol_reversed.svg';
import { useDocument } from '../lib/i18n';
import { SkipLink } from '../lib/SkipLink';
import { useFocusOnNavigation } from '../lib/use-focus-on-navigation';
import { useSavePreferences, useSession } from './session';
import { AdminMenu } from './Sidebar';
import { ADMIN_TEXT } from './texts';
import { UserMenu } from './UserMenu';

export function AdminLayout() {
  const { language, sidebar } = useSession();
  const savePreferences = useSavePreferences();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const content = useRef<HTMLElement>(null);
  const isTabletUp = useMediaQuery('(min-width: 768px)');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  useDocument(language, 'dashboard');
  useFocusOnNavigation(content);

  const text = ADMIN_TEXT[language];
  // Phones: drawer. Tablets: icons, with the drawer for names. Desktop: the user's choice.
  const collapsed = !isDesktop || sidebar === 'collapsed';
  const other = language === 'ar' ? 'en' : 'ar';
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <UiProvider language={language}>
      <SkipLink />
      <div
        className={cn(
          'grid min-h-dvh',
          isTabletUp &&
            (collapsed
              ? 'grid-cols-[var(--sidebar-rail)_minmax(0,1fr)]'
              : 'grid-cols-[var(--sidebar-width)_minmax(0,1fr)]'),
        )}
      >
        {isTabletUp && (
          <aside
            data-state={collapsed ? 'collapsed' : 'expanded'}
            className="sticky top-0 z-(--layer-sidebar) h-dvh overflow-y-auto overflow-x-hidden bg-sidebar"
          >
            <Link
              to="/admin"
              className={cn('flex items-center py-6', collapsed ? 'justify-center' : 'px-6')}
            >
              <img
                src={collapsed ? symbol : logo}
                alt="PRIME IIS"
                className={collapsed ? 'h-11 w-auto' : 'w-44.5'}
              />
            </Link>
            <AdminMenu collapsed={collapsed} />
          </aside>
        )}

        <div className="flex min-w-0 flex-col">
          <header className="sticky top-0 z-(--layer-sticky) flex min-h-(--bar-height) items-center gap-3 border-b bg-card px-4 md:px-7">
            {isDesktop ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label={collapsed ? text.expand : text.collapse}
                aria-expanded={!collapsed}
                onClick={() => savePreferences({ sidebar: collapsed ? 'expanded' : 'collapsed' })}
              >
                <ToggleIcon aria-hidden className="rtl:-scale-x-100" />
              </Button>
            ) : (
              <Drawer
                title={text.menu}
                open={drawerOpen}
                onOpenChange={setDrawerOpen}
                onNavigated={() => content.current?.focus({ preventScroll: true })}
                className="on-dark bg-sidebar"
                header={<img src={logo} alt="" className="w-44.5" />}
                trigger={
                  <Button size="icon" aria-label={text.menu}>
                    <Menu aria-hidden />
                  </Button>
                }
              >
                <AdminMenu onNavigate={() => setDrawerOpen(false)} />
              </Drawer>
            )}
            <Button
              lang={other}
              className="ms-auto"
              onClick={() => savePreferences({ language: other })}
            >
              {other === 'ar' ? 'العربية' : 'English'}
            </Button>
            <UserMenu />
          </header>
          <main
            ref={content}
            id="content"
            tabIndex={-1}
            className="mx-auto flex w-full max-w-(--dashboard-content) flex-1 flex-col gap-6 px-4 pt-6 pb-20 outline-none md:px-7 md:pt-7.5"
          >
            <Outlet />
          </main>
        </div>
      </div>
      <Toaster />
      <ScrollRestoration />
    </UiProvider>
  );
}
