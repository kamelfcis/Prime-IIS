import { DEFAULT_LANGUAGE, LANGUAGES, type SiteSnapshot } from '@prime/shared';
import { useSite } from './site-data';

/** Company facts for search engines. Unknown ones are left out, never guessed. */
function companyData(site: SiteSnapshot) {
  const { company, social, seo, language, services } = site;
  const phone = company.phone ?? company.whatsapp;
  const email = company.salesEmail ?? company.email;
  const root = company.website?.replace(/\/$/, '');
  const organization = {
    '@type': 'Organization',
    ...(root ? { '@id': `${root}/#company` } : {}),
    name: company.name,
    legalName: company.fullName,
    description: seo.description,
    ...(root ? { url: root } : {}),
    ...(company.logo ? { logo: company.logo.url } : {}),
    ...(company.address ? { address: company.address } : {}),
    ...(social.length ? { sameAs: social.map(({ url }) => url) } : {}),
    ...(phone || email
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'sales',
            availableLanguage: LANGUAGES,
            ...(phone ? { telephone: phone } : {}),
            ...(email ? { email } : {}),
          },
        }
      : {}),
    ...(services.length
      ? {
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: language === 'ar' ? 'الخدمات' : 'Services',
            itemListElement: services.map(({ name, description }) => ({
              '@type': 'Offer',
              itemOffered: { '@type': 'Service', name, description },
            })),
          },
        }
      : {}),
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organization,
      ...(root
        ? [
            {
              '@type': 'WebSite',
              '@id': `${root}/#website`,
              url: root,
              name: company.name,
              alternateName: company.fullName,
              inLanguage: LANGUAGES,
              publisher: { '@id': `${root}/#company` },
            },
          ]
        : []),
    ],
  };
}

/** Title, description and the address of the page in each language. React puts them into the head. */
export function SiteHead({
  path = '',
  ...own
}: {
  path?: string;
  /** For pages other than the homepage. */
  title?: string;
  description?: string;
}) {
  const site = useSite();
  const { seo, company, language, pictures } = site;
  const { title, description } = { ...seo, ...own };
  const root = company.website?.replace(/\/$/, '');
  const address = (lang: string) => `${root}/${lang}${path}`;
  const image = seo.picture ?? pictures.hero;
  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={company.name} />
      <meta property="og:locale" content={language === 'ar' ? 'ar_EG' : 'en_GB'} />
      <meta property="og:locale:alternate" content={language === 'ar' ? 'en_GB' : 'ar_EG'} />
      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
      {/* Lets search engines show a large picture beside the result */}
      <meta name="robots" content="max-image-preview:large" />
      {image && (
        <>
          <meta property="og:image" content={image.url} />
          <meta property="og:image:alt" content={image.alt} />
          {image.width && <meta property="og:image:width" content={String(image.width)} />}
          {image.height && <meta property="og:image:height" content={String(image.height)} />}
        </>
      )}
      {root && (
        <>
          <meta property="og:url" content={address(language)} />
          <link rel="canonical" href={address(language)} />
          {LANGUAGES.map((lang) => (
            <link key={lang} rel="alternate" hrefLang={lang} href={address(lang)} />
          ))}
          <link rel="alternate" hrefLang="x-default" href={address(DEFAULT_LANGUAGE)} />
        </>
      )}
      {!path && (
        <script
          type="application/ld+json"
          // "<" could end the element, so it is written in another way
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(companyData(site)).replace(/</g, '\\u003c'),
          }}
        />
      )}
    </>
  );
}
