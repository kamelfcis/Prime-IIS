import { DEFAULT_LANGUAGE, LANGUAGES } from '@prime/shared';
import { useSite } from './site-data';

/** Title, description and the address of the page in each language. React puts them into the head. */
export function SiteHead({ path = '' }: { path?: string }) {
  const { seo, company, language, pictures } = useSite();
  const root = company.website?.replace(/\/$/, '');
  const address = (lang: string) => `${root}/${lang}${path}`;
  return (
    <>
      <title>{seo.title}</title>
      <meta name="description" content={seo.description} />
      <meta property="og:title" content={seo.title} />
      <meta property="og:description" content={seo.description} />
      <meta property="og:type" content="website" />
      <meta property="og:locale" content={language === 'ar' ? 'ar_EG' : 'en_GB'} />
      {pictures.hero && <meta property="og:image" content={pictures.hero.url} />}
      {root && (
        <>
          <link rel="canonical" href={address(language)} />
          {LANGUAGES.map((lang) => (
            <link key={lang} rel="alternate" hrefLang={lang} href={address(lang)} />
          ))}
          <link rel="alternate" hrefLang="x-default" href={address(DEFAULT_LANGUAGE)} />
        </>
      )}
    </>
  );
}
