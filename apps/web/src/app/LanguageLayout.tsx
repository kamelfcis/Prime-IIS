import { directionOf, isLanguage } from '@prime/shared';
import { useLayoutEffect } from 'react';
import { Link, Outlet, useLocation, useParams } from 'react-router';
import { LanguageContext } from '../lib/language';
import { NotFoundPage } from '../pages/NotFoundPage';

export function LanguageLayout() {
  const { lang } = useParams();
  const { pathname } = useLocation();
  const language = isLanguage(lang) ? lang : null;

  useLayoutEffect(() => {
    if (!language) return;
    document.documentElement.lang = language;
    document.documentElement.dir = directionOf(language);
  }, [language]);

  if (!language) return <NotFoundPage />;

  const other = language === 'ar' ? 'en' : 'ar';
  return (
    <LanguageContext value={language}>
      <header className="flex justify-end p-4">
        <Link
          to={pathname.replace(/^\/[^/]+/, `/${other}`)}
          lang={other}
          className="px-3 py-3 underline"
        >
          {other === 'ar' ? 'العربية' : 'English'}
        </Link>
      </header>
      <Outlet />
    </LanguageContext>
  );
}
