import { Button, useUiLanguage } from '@prime/design-system';
import { Link } from 'react-router';
import { useText, type Texts } from '../lib/i18n';

const TEXT: Texts<{ title: string; body: string; home: string }> = {
  ar: {
    title: 'الصفحة غير موجودة',
    body: 'ربما تغيّر العنوان أو كُتب بشكل غير صحيح.',
    home: 'العودة إلى الرئيسية',
  },
  en: {
    title: 'Page not found',
    body: 'The address may have changed, or it was typed wrong.',
    home: 'Back to the homepage',
  },
};

export function NotFoundPage() {
  const text = useText(TEXT);
  const language = useUiLanguage();
  return (
    <div className="page-container py-20">
      <title>{`${text.title} | PRIME IIS`}</title>
      <meta name="robots" content="noindex" />
      <h1 className="text-section leading-[1.1] font-bold">{text.title}</h1>
      <p className="mt-3 text-muted-foreground">{text.body}</p>
      <Button asChild variant="primary" size="large" className="mt-8">
        <Link to={`/${language}`}>{text.home}</Link>
      </Button>
    </div>
  );
}
