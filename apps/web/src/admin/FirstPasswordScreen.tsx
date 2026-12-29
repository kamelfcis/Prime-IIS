import { Button } from '@prime/design-system';
import type { Texts } from '../lib/i18n';
import { PasswordForm } from './PasswordForm';
import { useSavePreferences, useSession, useSignOut } from './session';
import { SignedOutLayout } from './SignedOutLayout';

const TEXT: Texts<{ title: string; body: string; signOut: string }> = {
  ar: {
    title: 'اختار كلمة مرور جديدة',
    body: 'دخلت بكلمة مؤقتة. اختار كلمة تعرفها إنت بس عشان تكمّل.',
    signOut: 'خروج',
  },
  en: {
    title: 'Choose a new password',
    body: 'You used a temporary password. Choose one that only you know to continue.',
    signOut: 'Sign out',
  },
};

export function FirstPasswordScreen() {
  const { language } = useSession();
  const savePreferences = useSavePreferences();
  const signOut = useSignOut();
  const text = TEXT[language];
  return (
    <SignedOutLayout
      language={language}
      onLanguageChange={(next) => savePreferences({ language: next })}
      title={text.title}
      description={text.body}
    >
      <PasswordForm />
      <div className="mt-6 border-t pt-3">
        <Button variant="ghost" loading={signOut.isPending} onClick={() => signOut.mutate()}>
          {text.signOut}
        </Button>
      </div>
    </SignedOutLayout>
  );
}
