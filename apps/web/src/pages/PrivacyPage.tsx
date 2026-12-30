import { useText, type Texts } from '../lib/i18n';
import { RichText } from '../site/rich-text';
import { useSite } from '../site/site-data';
import { SiteHead } from '../site/SiteHead';
import { SITE_TEXT } from '../site/texts';
import { Heading } from '../site/ui';
import { NotFoundPage } from './NotFoundPage';

const TEXT: Texts<{ description: string }> = {
  ar: { description: 'كيف تتعامل PRIME IIS مع البيانات التي ترسلها إلينا عبر الموقع.' },
  en: { description: 'How PRIME IIS handles the data that you send us through the website.' },
};

/** Exists only while the dashboard has a policy to show. */
export function PrivacyPage() {
  const { privacy } = useSite();
  const { privacy: title } = useText(SITE_TEXT);
  const { description } = useText(TEXT);
  if (!privacy) return <NotFoundPage />;
  return (
    <article className="page-container py-16 md:py-24">
      <SiteHead path="/privacy" title={`${title} | PRIME IIS`} description={description} />
      <div className="flex max-w-190 flex-col gap-6 text-[18px] leading-[1.65] rtl:leading-[1.85]">
        <Heading as="h1">{title}</Heading>
        <RichText>{privacy}</RichText>
      </div>
    </article>
  );
}
