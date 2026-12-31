import { Button, cn } from '@prime/design-system';
import type { SitePicture } from '@prime/shared';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { BrandNames } from '../../site/BrandNames';
import { ProfileSection } from '../../site/ProfileSection';
import { QuoteLink } from '../../site/QuoteLink';
import { QuoteSection } from '../../site/QuoteSection';
import { SectionLink } from '../../site/SectionLink';
import { goToSection, isShown } from '../../site/sections';
import { Heading, Picture, Section, SWIPE_ROW, Text } from '../../site/ui';
import { SectionsInOrder, type Sections } from '../SectionsInOrder';
import type { TemplateProps } from '../registry';

function Hero({ site, onPart }: TemplateProps<'a'> & { onPart: (part: string) => void }) {
  const { presentation: text, pictures } = site;
  const id = useId();
  const withQuote = isShown(site, 'quote');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onPart(String(new FormData(event.currentTarget).get('part') ?? '').trim());
    goToSection('quote');
  }
  return (
    <section className="grid grid-cols-1 overflow-hidden bg-secondary lg:grid-cols-[680fr_760fr]">
      <div className="flex flex-col justify-center gap-7 py-14 ps-[max(clamp(20px,5vw,80px),calc((100vw-var(--container))/2))] pe-[clamp(20px,4vw,56px)] lg:py-26">
        <Heading as="h1" size="hero-a" className="enter-slide">
          {text.heroTitle}
        </Heading>
        <Text className="enter [animation-delay:100ms] max-w-130 text-[20px]">{text.heroBody}</Text>
        {withQuote && (
          <form
            onSubmit={submit}
            className="enter [animation-delay:200ms] flex w-full max-w-140 flex-col gap-2.5"
          >
            <label htmlFor={id} className="text-[16px] font-semibold">
              {text.partLabel}
            </label>
            <div className="flex flex-wrap gap-2.5">
              <input
                id={id}
                name="part"
                autoComplete="off"
                className="min-h-14 min-w-0 flex-[1_1_260px] rounded-sm border border-input bg-background px-4 text-[17px]"
              />
              <Button type="submit" variant="primary" size="large" className="max-sm:flex-1">
                {text.partButton}
              </Button>
            </div>
          </form>
        )}
        {isShown(site, 'profile') && (
          <SectionLink
            section="profile"
            className="enter [animation-delay:300ms] -mt-4 inline-flex min-h-(--touch) items-center self-start text-[16px] font-medium underline underline-offset-5"
          >
            {text.profileLink}
          </SectionLink>
        )}
      </div>
      <Picture
        picture={pictures.hero}
        priority
        sizes="(min-width: 1024px) 54vw, 100vw"
        className="enter-picture h-full max-h-[62vh] min-h-70 w-full object-cover lg:max-h-none lg:min-h-160 lg:lean-start"
      />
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
