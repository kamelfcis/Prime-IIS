import { cn, useUiLanguage } from '@prime/design-system';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import logo from '../assets/PRIME-IIS_horizontal_reversed.svg';
import { useText } from '../lib/i18n';
import { isShown } from './sections';
import { formatPhone, usePreviewSearch, useSite, whatsappLink } from './site-data';
import { SITE_TEXT } from './texts';

const LINK =
  'inline-flex min-h-(--touch) items-center text-navy-100 underline-offset-4 hover:text-white hover:underline';

function Column({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <h2 className="mb-1.5 font-sans text-[17px] font-semibold text-white">{title}</h2>
      <ul className="text-[16px]">{children}</ul>
    </div>
  );
}

export function SiteFooter() {
  const text = useText(SITE_TEXT);
  const language = useUiLanguage();
  const search = usePreviewSearch();
  const site = useSite();
  const { company, services, social, texts } = site;
  const core = services.filter(({ availability }) => availability === 'core');
  const contacts = [
    company.phone && { href: `tel:${company.phone}`, label: formatPhone(company.phone) },
    company.whatsapp && {
      href: whatsappLink(company.whatsapp),
      label: formatPhone(company.whatsapp),
    },
    company.email && { href: `mailto:${company.email}`, label: company.email },
  ].filter((item) => item !== null && item !== '');

  return (
    <footer id="contact" className="on-dark bg-background text-navy-100">
      <div className="page-container pt-14 pb-8 md:pb-10 md:pt-22">
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 sm:gap-x-10 sm:gap-y-11 lg:grid-cols-4">
          <div className="max-sm:col-span-2">
            <img
              src={company.logoReversed?.url ?? logo}
              alt={company.name}
              width={230}
              height={60}
              loading="lazy"
              className="h-auto"
            />
            <p className="mt-5.5 max-w-[32ch] text-[16px] text-navy-200">
              {texts['footer.tagline']}
            </p>
          </div>
          {isShown(site, 'services') && core.length > 0 && (
            <Column title={text.sections.services} className="max-sm:col-span-2">
              {core.map(({ id, name }) => (
                <li key={id}>
                  <Link to={`/${language}${search}#services`} className={LINK}>
                    {name}
                  </Link>
                </li>
              ))}
            </Column>
          )}
          <Column title={text.sections.contact}>
            {contacts.map(({ href, label }) => (
              <li key={label}>
                <a href={href} className={LINK}>
                  <span className="ltr-value">{label}</span>
                </a>
              </li>
            ))}
            {company.address && <li className="py-2.5">{company.address}</li>}
          </Column>
          {social.length > 0 && (
            <Column title={text.follow}>
              {social.map(({ platform, label, url }) => (
                <li key={platform}>
                  <a href={url} className={LINK} lang="en">
                    {label}
                  </a>
                </li>
              ))}
            </Column>
          )}
        </div>
        <div className="mt-10 flex md:mt-16 flex-wrap items-center justify-between gap-x-8 border-t pt-6.5 text-[15px] text-navy-300">
          <span className="ltr-value">© {company.name}</span>
          {site.privacy && (
            <Link to={`/${language}/privacy${search}`} className={cn(LINK, '-my-3')}>
              {text.privacy}
            </Link>
          )}
        </div>
      </div>
    </footer>
  );
}
