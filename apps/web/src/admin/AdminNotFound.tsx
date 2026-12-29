import { Button, Card, EmptyState } from '@prime/design-system';
import { SearchX } from 'lucide-react';
import { Link } from 'react-router';
import { useText, type Texts } from '../lib/i18n';
import { PageHeader } from './PageHeader';

const TEXT: Texts<{ title: string; body: string; home: string }> = {
  ar: { title: 'الشاشة غير موجودة', body: 'راجع العنوان أو ارجع للرئيسية.', home: 'الرئيسية' },
  en: { title: 'Screen not found', body: 'Check the address, or go back.', home: 'Overview' },
};

export function AdminNotFound() {
  const text = useText(TEXT);
  return (
    <>
      <PageHeader title={text.title} />
      <Card>
        <EmptyState
          icon={SearchX}
          title={text.body}
          action={
            <Button asChild variant="primary">
              <Link to="/admin">{text.home}</Link>
            </Button>
          }
        />
      </Card>
    </>
  );
}
