import { Button, cn } from '@prime/design-system';
import { useText } from '../lib/i18n';
import { useIsBetween } from './motion';
import { isShown } from './sections';
import { SectionLink } from './SectionLink';
import { useSite, whatsappLink } from './site-data';
import { SITE_TEXT } from './texts';
import { WhatsAppIcon } from './WhatsAppIcon';

/** On phones, the quotation is always one touch away: after the first screen, until the form. */
export function QuickBar({ tone }: { tone: 'light' | 'dark' }) {
  const text = useText(SITE_TEXT);
  const site = useSite();
  const isOpen = useIsBetween('quote');
  if (!isShown(site, 'quote')) return null;
  const { whatsapp } = site.company;
  return (
    <aside
      aria-label={text.quick}
      inert={!isOpen}
      className={cn(
        'fixed inset-x-0 bottom-0 z-(--layer-sticky) flex gap-2.5 border-t bg-background px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] text-foreground shadow-[0_-8px_28px_rgb(11_18_32/0.14)] transition-[translate,visibility] duration-(--duration-slow) ease-brand sm:hidden',
        tone === 'dark' && 'on-dark',
        !isOpen && 'invisible translate-y-full',
      )}
    >
      <Button asChild variant="action" size="large" className="flex-1">
        <SectionLink section="quote">{text.quote}</SectionLink>
      </Button>
      {whatsapp && (
        <Button asChild variant="whatsapp" size="large" className="px-4 [&_svg]:size-7">
          <a href={whatsappLink(whatsapp)} aria-label={text.whatsapp}>
            <WhatsAppIcon />
          </a>
        </Button>
      )}
    </aside>
  );
}
