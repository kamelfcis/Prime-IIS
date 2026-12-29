import { useUiLanguage } from '@prime/design-system';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import logo from '../assets/PRIME-IIS_horizontal_reversed.svg';
import { useText } from '../lib/i18n';
import { COMPANY } from './company';
import { SECTION_KEYS, SITE_TEXT } from './texts';

const LINK =
  'inline-flex min-h-(--touch) items-center text-steel-200 underline-offset-4 hover:text-white hover:underline';

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-2 text-h4 font-semibold text-white">{title}</h2>
      <ul className="text-[16px]">{children}</ul>
    </div>
  );
}

export function SiteFooter() {
  const text = useText(SITE_TEXT);
  const language = useUiLanguage();
  return (
    <footer className="on-dark bg-background text-steel-200">
      <div className="page-container grid gap-10 py-16 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]">
        <div>
          <img
            src={logo}
            alt="PRIME IIS"
            width={206}
            height={53}
            loading="lazy"
            className="h-auto"
          />
          <p className="mt-5 max-w-[32ch]">{text.tagline}</p>
        </div>
        <Column title={text.sectionList}>
          {SECTION_KEYS.filter((key) => key !== 'contact').map((key) => (
            <li key={key}>
              <Link to={`/${language}#${key}`} className={LINK}>
                {text.sections[key]}
              </Link>
            </li>
          ))}
        </Column>
        <Column title={text.sections.contact}>
          <li>
            <a href={COMPANY.whatsapp.href} className={LINK}>
              <span className="me-2">{text.whatsapp}</span>
              <span className="ltr-value">{COMPANY.whatsapp.label}</span>
            </a>
          </li>
        </Column>
        <Column title={text.follow}>
          {COMPANY.social.map(({ label, href }) => (
            <li key={label}>
              <a href={href} className={LINK} lang="en">
                {label}
              </a>
            </li>
          ))}
        </Column>
      </div>
      <div className="page-container">
        <p className="border-t py-6 text-small">
          <span className="ltr-value">© PRIME IIS</span>
        </p>
      </div>
    </footer>
  );
}
