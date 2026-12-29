import { cn, Tooltip, useUiLanguage } from '@prime/design-system';
import { NavLink } from 'react-router';
import { useText } from '../lib/i18n';
import { navigationFor } from './navigation';
import { useSession } from './session';
import { ADMIN_TEXT } from './texts';

/** The menu itself. The sidebar and the mobile drawer both use it. */
export function AdminMenu({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const language = useUiLanguage();
  const text = useText(ADMIN_TEXT);
  const { permissions } = useSession();
  return (
    <nav aria-label={text.navigation} className="px-3.5 pb-6">
      {navigationFor(permissions).map((group, index) => {
        const label = group.label?.[language];
        const id = `admin-group-${index}`;
        return (
          <div key={id}>
            {label && (
              <>
                {collapsed && <hr className="mx-2 my-3 border-sidebar-active" />}
                <p
                  id={id}
                  className={cn(
                    'px-3 pt-4 pb-1.5 text-caption text-sidebar-muted',
                    collapsed && 'sr-only',
                  )}
                >
                  {label}
                </p>
              </>
            )}
            <ul aria-labelledby={label ? id : undefined}>
              {group.screens.map(({ path, icon: Icon, label: name }) => (
                <li key={path}>
                  <Tooltip
                    label={name[language]}
                    side={language === 'ar' ? 'left' : 'right'}
                    disabled={!collapsed}
                  >
                    <NavLink
                      to={path ? `/admin/${path}` : '/admin'}
                      end={!path}
                      onClick={onNavigate}
                      className={cn(
                        'flex min-h-(--nav-row) items-center gap-3 rounded-md px-3 font-medium text-sidebar-foreground hover:bg-sidebar-hover',
                        'aria-[current=page]:bg-sidebar-active aria-[current=page]:text-white aria-[current=page]:[&_svg]:text-primary',
                        collapsed && 'justify-center px-0',
                      )}
                    >
                      <Icon aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
                      <span className={cn(collapsed && 'sr-only')}>{name[language]}</span>
                    </NavLink>
                  </Tooltip>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}
