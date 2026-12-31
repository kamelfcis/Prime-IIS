import { Button, cn } from '@prime/design-system';
import type { SitePicture } from '@prime/shared';
import { ArrowRight, Search } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { BrandNames } from '../../site/BrandNames';
import { ProfileSection } from '../../site/ProfileSection';
import { QuoteLink } from '../../site/QuoteLink';
import { QuoteSection } from '../../site/QuoteSection';
import { SectionLink } from '../../site/SectionLink';
import { goToSection, isShown } from '../../site/sections';
import { whatsappLink } from '../../site/site-data';
import { SITE_TEXT } from '../../site/texts';
import { WhatsAppIcon } from '../../site/WhatsAppIcon';
import { useText } from '../../lib/i18n';
import { Heading, Picture, Section, SWIPE_ROW, Text } from '../../site/ui';
import { SectionsInOrder, type Sections } from '../SectionsInOrder';
import type { TemplateProps } from '../registry';

function Hero({ site, onPart }: TemplateProps<'a'> & { onPart: (part: string) => void }) {
  const { presentation: text, pictures } = site;
  const id = useId();
  const words = useText(SITE_TEXT);
  const withQuote = isShown(site, 'quote');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onPart(String(new FormData(event.currentTarget).get('part') ?? '').trim());
    goToSection('quote');
  }
  return (
    <section className="hero-navy grid grid-cols-1 overflow-hidden bg-secondary lg:grid-cols-[680fr_760fr]">
      <div className="relative flex flex-col justify-center gap-5 pt-1 pb-12 ps-[max(clamp(20px,5vw,80px),calc((100vw-var(--container))/2))] pe-[clamp(20px,5vw,80px)] lg:gap-7 lg:py-26 lg:pe-[clamp(20px,4vw,56px)]">
        {/* Safari keeps an inherited color when a tablet is turned, so the texts name their own */}
        <Heading
          as="h1"
          size="hero-a"
          className="enter-slide text-white max-sm:text-[33px] lg:text-foreground"
        >
          {text.heroTitle}
        </Heading>
        <Text className="enter max-w-130 [animation-delay:100ms] max-lg:text-navy-100 lg:text-[20px]">
          {text.heroBody}
        </Text>
        {withQuote && (
          <form
            onSubmit={submit}
            className="enter flex w-full max-w-140 flex-col gap-2.5 text-navy-900 [animation-delay:200ms] max-lg:mt-1 max-lg:rounded-[20px] max-lg:bg-white max-lg:p-4.5 max-lg:shadow-[0_24px_40px_-16px_rgb(0_0_0/0.6)]"
          >
            <label htmlFor={id} className="text-[16px] font-semibold">
              {text.partLabel}
            </label>
            <div className="flex flex-wrap gap-2.5">
              <div className="relative min-w-0 flex-[1_1_100%] lg:flex-[1_1_260px]">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 start-4 my-auto size-5 text-steel-500"
                />
                <input
                  id={id}
                  name="part"
                  autoComplete="off"
                  className="min-h-14 w-full rounded-[12px] border border-input bg-background ps-12 pe-4 text-[17px]"
                />
              </div>
              <Button
                type="submit"
                variant="action"
                size="site"
                className="max-sm:px-2.5 max-lg:flex-[1.4_1_auto]"
              >
                {text.partButton}
                <span className="rounded-[8px] bg-white/18 p-1.5">
                  <ArrowRight aria-hidden className="rtl:-scale-x-100" />
                </span>
              </Button>
              {site.company.whatsapp && (
                <Button
                  asChild
                  variant="whatsapp"
                  size="site"
                  className="px-4 max-sm:px-2.5 max-lg:flex-[1_1_auto] lg:hidden [&_svg]:size-6.5"
                >
                  <a href={whatsappLink(site.company.whatsapp)}>
                    <WhatsAppIcon />
                    {words.whatsapp}
                  </a>
                </Button>
              )}
            </div>
          </form>
        )}
        {isShown(site, 'products') && (
          <ul className="swipe-row enter flex gap-2 [animation-delay:300ms] *:shrink-0 sm:flex-wrap lg:hidden">
            {site.categories.map(({ id: key, name }) => (
              <li key={key}>
                <SectionLink
                  section="products"
                  className="inline-flex min-h-(--touch) items-center rounded-full border border-white/25 bg-white/8 px-4 text-[15px] text-white font-semibold whitespace-nowrap"
                >
                  {name}
                </SectionLink>
              </li>
            ))}
          </ul>
        )}
        {isShown(site, 'profile') && (
          <SectionLink
            section="profile"
            className="enter inline-flex min-h-(--touch) items-center self-start text-[16px] font-medium text-white underline underline-offset-5 lg:text-foreground [animation-delay:300ms] max-lg:-my-2 lg:-mt-4"
          >
            {text.profileLink}
          </SectionLink>
        )}
      </div>
      <div className="hero-cut max-lg:order-first max-lg:bg-linear-to-r max-lg:from-orange-500 max-lg:to-orange-300 max-lg:pb-3">
        <Picture
          picture={pictures.hero}
          priority
          sizes="(min-width: 1024px) 54vw, 100vw"
          className="enter-picture hero-cut h-[clamp(230px,70vw,440px)] w-full object-cover lg:h-full lg:min-h-160 lg:lean-start"
        />
      </div>
    </section>
  );
}

function ServiceBlock({
  picture,
  title,
  body,
  points,
  reverse = false,
}: {
  picture: SitePicture | null | undefined;
  title: string;
  body: string;
  points: readonly ReactNode[];
  reverse?: boolean;
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 items-center gap-x-18 gap-y-10',
        reverse ? 'lg:grid-cols-[584fr_624fr]' : 'lg:grid-cols-[624fr_584fr]',
      )}
    >
      <Picture
        picture={picture}
        sizes="(min-width: 1024px) 50vw, 100vw"
        className={cn('h-[clamp(240px,60vw,480px)] w-full object-cover', reverse && 'lg:order-2')}
      />
      <div className="flex min-w-0 flex-col gap-5">
        <Heading as="h3" size="block">
          {title}
        </Heading>
        <Text className="text-steel-600">{body}</Text>
        <ul>
          {points.map((point, index) => (
            <li key={index} className="border-t py-3.75 text-[18px]">
              {point}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** The texts of the supply block belong to this service, whatever its position is. */
const SUPPLY_SERVICE = 'service-spare-parts';

/** Template A, Corporate Precision: light and direct, and it starts with a part number. */
export default function HomeA({ site }: TemplateProps<'a'>) {
  const { presentation: text, texts, services, categories, brands } = site;
  const [part, setPart] = useState('');
  const core = services.filter(({ availability }) => availability === 'core');
  const onRequest = services.filter(({ availability }) => availability === 'on_request');
  const supply = core.find(({ id }) => id === SUPPLY_SERVICE);
  const repair = core.filter((service) => service !== supply);

  const sections: Sections = {
    products: (
      <Section id="products">
        <div className="flex flex-wrap items-end justify-between gap-x-15 gap-y-5">
          <Heading>{text.productsTitle}</Heading>
          <Text className="max-w-110 text-steel-600">{text.productsBody}</Text>
        </div>
        <ul
          className={cn(
            'grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-7',
            SWIPE_ROW,
          )}
        >
          {categories.map(({ id, name, description, picture }) => (
            <li key={id}>
              <QuoteLink className="group flex flex-col">
                <span className="overflow-hidden">
                  <Picture
                    picture={picture}
                    alt=""
                    sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw"
                    className="aspect-4/3 w-full object-cover transition-transform duration-(--duration-slow) ease-brand group-hover:scale-104"
                  />
                </span>
                <span className="flex flex-col gap-2 pt-5.5">
                  <Heading as="h3" size="tile-a" className="max-sm:text-[20px]">
                    {name}
                  </Heading>
                  <Text className="text-[16.5px] text-steel-600">{description}</Text>
                </span>
              </QuoteLink>
            </li>
          ))}
        </ul>
      </Section>
    ),
    services: (
      <Section id="services" className="bg-secondary">
        <Heading className="max-w-190">{text.servicesTitle}</Heading>
        {supply && (
          <ServiceBlock
            picture={supply.picture}
            title={supply.name}
            body={text.supplyBody}
            points={text.supplyPoints}
          />
        )}
        {repair.length > 0 && (
          <ServiceBlock
            reverse
            picture={repair.find(({ picture }) => picture)?.picture}
            title={text.repairTitle}
            body={text.repairBody}
            points={repair.map(({ name }) => name)}
          />
        )}
      </Section>
    ),
    brands: (
      <Section id="brands">
        <Heading>{text.brandsTitle}</Heading>
        <BrandNames brands={brands} notice={texts['brands.notice']} />
      </Section>
    ),
    support: (
      <Section id="support" space="m">
        <div className="grid grid-cols-1 gap-x-20 gap-y-10 lg:grid-cols-2">
          <div className="flex flex-col gap-4.5">
            <Heading>{text.supportTitle}</Heading>
            <Text className="text-steel-600">{texts['support.body']}</Text>
          </div>
          <ul>
            {onRequest.map(({ id, name, description }) => (
              <li key={id} className="flex flex-col gap-1.25 border-t py-5">
                <Heading as="h3" size="item">
                  {name}
                </Heading>
                <Text className="text-[16.5px] text-steel-600">{description}</Text>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    ),
    quote: <QuoteSection partNumber={part} />,
    profile: <ProfileSection />,
  };

  return (
    <>
      <Hero site={site} onPart={setPart} />
      <SectionsInOrder site={site} sections={sections} />
    </>
  );
}
