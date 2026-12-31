import { Button, cn, Drawer, useMediaQuery, useUiLanguage } from '@prime/design-system';
import { Menu } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import logoReversed from '../assets/PRIME-IIS_horizontal_reversed.svg';
import logo from '../assets/PRIME-IIS_horizontal_color.svg';
import { useText } from '../lib/i18n';
import { isFinishedPage } from './finished-page';
import { useCurrentSection } from './motion';
import { goToSection, isShown } from './sections';
import { usePreviewSearch, useSite, whatsappLink } from './site-data';
import { WhatsAppIcon } from './WhatsAppIcon';
import { SECTION_KEYS, SITE_TEXT } from './texts';

/** The header of all three templates. Template B uses the dark tone. */
export function SiteHeader({ tone = 'light' }: { tone?: 'light' | 'dark' }) {
  const text = useText(SITE_TEXT);
  const language = useUiLanguage();
  const { pathname } = useLocation();
  const search = usePreviewSearch();
  const site = useSite();
  const { company } = site;
  const [menuOpen, setMenuOpen] = useState(false);
  // A window that grows past the menu's width must not keep an invisible page lock
  const inline = useMediaQuery('(min-width: 1280px)');

  const other = language === 'ar' ? 'en' : 'ar';
  const home = `/${language}`;
  const sections = SECTION_KEYS.filter((key) => key === 'contact' || isShown(site, key));
  const current = useCurrentSection(sections);
  const withQuote = isShown(site, 'quote');
  const ownLogo = tone === 'dark' ? company.logoReversed : company.logo;

  return (
    <header
      className={cn(
        'site-header sticky top-0 z-(--layer-sticky) text-foreground',
        tone === 'dark' ? 'on-dark bg-(--stage-dark)' : 'border-b bg-background',
      )}
    >
      <div className="page-container flex min-h-(--header-height) items-center gap-3 xl:gap-8">
        <Link
          to={home + search}
          aria-label={text.home}
          className="me-auto flex min-h-(--touch) min-w-0 items-center xl:me-0 xl:shrink-0"
        >
          <img
            src={ownLogo?.url ?? (tone === 'dark' ? logoReversed : logo)}
            alt=""
            width={206}
            height={53}
            className="h-auto w-37.5 sm:w-51.5"
          />
        </Link>

        <nav aria-label={text.mainNav} className="hidden flex-1 justify-center gap-7 xl:flex">
          {sections.map((key) => (
            <Link
              key={key}
              to={`${home}${search}#${key}`}
              aria-current={key === current ? 'location' : undefined}
              className="nav-line relative flex min-h-(--touch) items-center text-[16px] font-medium"
            >
              {text.sections[key]}
            </Link>
          ))}
        </nav>

        <Link
          to={pathname.replace(/^\/[^/]+/, `/${other}`) + search}
          // A finished page holds one language
          reloadDocument={isFinishedPage()}
          lang={other}
          hrefLang={other}
          className="flex min-h-(--touch) items-center px-2 text-[16px] font-medium underline-offset-6 hover:underline"
        >
          {other === 'ar' ? 'العربية' : 'English'}
        </Link>
        {withQuote && (
          <Button asChild variant="action" size="large" className="hidden sm:inline-flex">
            <Link to={`${home}${search}#quote`}>{text.quote}</Link>
          </Button>
        )}

        <Drawer
          side="end"
          title={text.menu}
          open={menuOpen && !inline}
          onOpenChange={setMenuOpen}
          onNavigated={() => goToSection(window.location.hash.slice(1))}
          trigger={
            <Button size="icon" aria-label={text.menu} className="xl:hidden">
              <Menu aria-hidden />
            </Button>
          }
        >
          <nav aria-label={text.mainNav} className="border-y">
            {sections.map((key) => (
              <Link
                key={key}
                to={`${home}${search}#${key}`}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-15 items-center border-b px-5 text-lead font-medium -outline-offset-3 last:border-b-0 hover:bg-row-hover"
              >
                {text.sections[key]}
              </Link>
            ))}
          </nav>
          <div className="flex flex-col gap-3 p-5">
            {withQuote && (
              <Button asChild variant="action" size="large">
                <Link to={`${home}${search}#quote`} onClick={() => setMenuOpen(false)}>
                  {text.quote}
                </Link>
              </Button>
            )}
            {company.whatsapp && (
              <Button asChild variant="whatsapp" size="large" className="[&_svg]:size-6">
                <a href={whatsappLink(company.whatsapp)}>
                  <WhatsAppIcon />
                  {text.whatsapp}
                </a>
              </Button>
            )}
          </div>
        </Drawer>
      </div>
    </header>
  );
}
