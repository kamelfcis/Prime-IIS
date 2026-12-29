import { Card, EmptyState } from '@prime/design-system';
import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { useText, type Texts } from '../lib/i18n';
import type { AdminScreen } from './navigation';
import { PageHeader } from './PageHeader';
import { useSession } from './session';

const TEXT: Texts<{ title: string; body: string }> = {
  ar: { title: 'الشاشة دي مش ضمن صلاحياتك', body: 'لو محتاجها، اطلبها من مالك النظام.' },
  en: {
    title: 'Your role does not include this screen',
    body: 'Ask the system owner if you need it.',
  },
};

/** Explains a missing right. The protection itself is in the API. */
export function ScreenGuard({ screen, children }: { screen: AdminScreen; children: ReactNode }) {
  const text = useText(TEXT);
  const { permissions, language } = useSession();
  if (!screen.permission || permissions.includes(screen.permission)) return children;
  return (
    <>
      <PageHeader title={screen.label[language]} />
      <Card>
        <EmptyState icon={Lock} title={text.title} body={text.body} />
      </Card>
    </>
  );
}
