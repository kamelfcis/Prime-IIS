import { Link } from 'react-router';
import { useLanguage } from '../lib/language';

const TEXT = {
  ar: { title: 'الصفحة غير موجودة', home: 'العودة إلى الرئيسية' },
  en: { title: 'Page not found', home: 'Back to the homepage' },
};

export function NotFoundPage() {
  const language = useLanguage();
  const text = TEXT[language];
  return (
    <main className="mx-auto max-w-3xl p-6">
      <title>{`${text.title} | PRIME IIS`}</title>
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <Link to={`/${language}`} className="mt-3 inline-block py-3 underline">
        {text.home}
      </Link>
    </main>
  );
}
