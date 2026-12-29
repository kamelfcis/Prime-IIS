import { Button, DropdownItem, DropdownMenu, DropdownSeparator, toast } from '@prime/design-system';
import { ROLES } from '@prime/shared';
import { CircleUserRound, KeyRound, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useText, type Texts } from '../lib/i18n';
import { ERROR_TEXT } from './errors';
import { useSession, useSignOut } from './session';

const TEXT: Texts<{ menu: string; account: string; signOut: string }> = {
  ar: { menu: 'حسابي', account: 'الحساب وكلمة المرور', signOut: 'خروج' },
  en: { menu: 'My account', account: 'Account and password', signOut: 'Sign out' },
};

export function UserMenu() {
  const text = useText(TEXT);
  const errors = useText(ERROR_TEXT);
  const { name, role, language } = useSession();
  const navigate = useNavigate();
  const signOut = useSignOut();
  return (
    <DropdownMenu
      trigger={
        <Button variant="ghost" aria-label={`${text.menu}: ${name}`} className="max-md:px-3">
          <CircleUserRound aria-hidden />
          <span className="max-w-40 truncate max-md:hidden">{name}</span>
        </Button>
      }
    >
      <div className="px-3 py-2 text-small">
        <p className="font-semibold">{name}</p>
        <p className="text-muted-foreground">
          {ROLES[role][language === 'ar' ? 'nameAr' : 'nameEn']}
        </p>
      </div>
      <DropdownSeparator />
      <DropdownItem onSelect={() => void navigate('/admin/account')}>
        <KeyRound aria-hidden />
        {text.account}
      </DropdownItem>
      <DropdownItem
        onSelect={() => signOut.mutate(undefined, { onError: () => toast.error(errors.failed) })}
      >
        <LogOut aria-hidden className="rtl:-scale-x-100" />
        {text.signOut}
      </DropdownItem>
    </DropdownMenu>
  );
}
