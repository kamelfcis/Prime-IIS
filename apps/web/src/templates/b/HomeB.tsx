import { Button, cn } from '@prime/design-system';
import type { SitePicture } from '@prime/shared';
import { useText } from '../../lib/i18n';
import { BrandNames } from '../../site/BrandNames';
import { ProfileSection } from '../../site/ProfileSection';
import { QuoteLink } from '../../site/QuoteLink';
import { QuoteSection } from '../../site/QuoteSection';
import { SectionLink } from '../../site/SectionLink';
import { isShown } from '../../site/sections';
import { SITE_TEXT } from '../../site/texts';
import { Heading, Picture, Section, SWIPE_ROW, Text } from '../../site/ui';
import { SectionsInOrder, type Sections } from '../SectionsInOrder';
import type { TemplateProps } from '../registry';
import { MotorStage } from './MotorStage';

function Tile({
  picture,
  name,
  body,
  className,
}: {
  picture: SitePicture | null | undefined;
  name: string;
  body: string;
  className?: string;
}) {
  return (
    <li className={className}>
      <QuoteLink className="group relative block h-[clamp(300px,60vw,420px)] overflow-hidden bg-navy-900">
        <Picture
          picture={picture}
          alt=""
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="absolute inset-0 size-full object-cover transition-transform duration-(--duration-slow) ease-brand group-hover:scale-105"
        />
        <span className="absolute inset-0 bg-linear-to-b from-transparent from-40% to-navy-950/94" />
        {/* As high as the text, so it stays readable on a bright picture too */}
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-1.5 bg-linear-to-b from-transparent to-navy-950/70 to-45% px-7 pt-14 pb-6.5">
          <Heading as="h3" size="tile-b">
            {name}
          </Heading>
          <Text className="text-[16.5px] text-navy-100">{body}</Text>
        </span>
      </QuoteLink>
    </li>
  );
}

function ServiceList({
  services,
  className,
}: {
  services: TemplateProps<'b'>['site']['services'];
  className: string;
}) {
  return (
    <ul className={cn('grid grid-cols-1 gap-8 sm:grid-cols-2', className)}>
      {services.map(({ id, name, description }) => (
        <li key={id} className="flex flex-col gap-2 border-t-2 pt-6 pb-2">
          <Heading as="h3" size="tile-a">
            {name}
          </Heading>
          <Text className="text-[17px] text-navy-200">{description}</Text>
        </li>
      ))}
    </ul>
  );
}

/** Template B, Industrial Cinematic: dark, with a motor that opens part by part. */
export default function HomeB({ site }: TemplateProps<'b'>) {
  const { presentation: text, texts, pictures, services, categories, brands } = site;
  const labels = useText(SITE_TEXT);
  const core = services.filter(({ availability }) => availability === 'core');
  const onRequest = services.filter(({ availability }) => availability === 'on_request');

  const shown = site.sectionOrder.filter((section) => isShown(site, section));
  const followsServices = shown[shown.indexOf('products') - 1] === 'services';
  const sections: Sections = {
    services: (
      <Section id="services" space="xl">
        <div className="grid grid-cols-1 gap-x-20 gap-y-7 lg:grid-cols-2">
          <Heading size="statement">{text.statementTitle}</Heading>
          <div className="flex flex-col justify-end gap-4.5">
            <Text className="text-[20px] text-navy-100">{text.statementBody}</Text>
            <Text className="text-navy-300">{text.statementNote}</Text>
          </div>
        </div>
        <ServiceList services={core} className="lg:grid-cols-4" />
      </Section>
    ),
    products: (
      <Section
        id="products"
        space="xl"
        // Both are on the same background, so one distance between them is enough
        className={cn(followsServices && 'pt-0')}
      >
        <Heading size="strong">{text.productsTitle}</Heading>
        <ul className={cn('grid grid-cols-1 gap-4 lg:grid-cols-2', SWIPE_ROW)}>
          {categories.map(({ id, name, description, picture }) => (
            <Tile key={id} picture={pictures[id] ?? picture} name={name} body={description} />
          ))}
          <Tile
            picture={pictures.repair}
            name={text.repairTitle}
            body={text.repairBody}
            // An odd number of tiles ends with a wide one instead of a gap
            className={cn(categories.length % 2 === 0 && 'lg:col-span-2')}
          />
        </ul>
      </Section>
    ),
    brands: (
      <Section id="brands" space="m" className="bg-navy-900">
        <Heading>{text.brandsTitle}</Heading>
        <BrandNames brands={brands} notice={texts['brands.notice']} />
      </Section>
    ),
    support: (
      <Section id="support">
        <div className="flex max-w-180 flex-col gap-4">
          <Heading size="strong">{text.supportTitle}</Heading>
          <Text className="text-[19px] text-navy-200">{texts['support.body']}</Text>
        </div>
        <ServiceList services={onRequest} className="lg:grid-cols-3" />
      </Section>
    ),
    quote: <QuoteSection />,
    profile: <ProfileSection className="on-dark bg-background" />,
  };

  return (
    <div className="on-dark bg-background text-foreground">
      <section className="overflow-hidden bg-(--stage-dark)">
        <div className="relative z-1 page-container grid grid-cols-1 items-end gap-x-16 gap-y-6 pt-10 max-md:pb-8 lg:grid-cols-[minmax(0,820fr)_minmax(0,400fr)] lg:pt-14">
          <Heading as="h1" size="hero-b" className="enter-slide">
            {text.heroTitle}
          </Heading>
          <div className="enter [animation-delay:150ms] flex max-w-100 flex-col gap-6">
            <Text className="text-[20px] text-navy-100">{text.heroBody}</Text>
            <div className="flex flex-wrap gap-3.5">
              {isShown(site, 'quote') && (
                <Button asChild variant="primary" size="large">
                  <SectionLink section="quote">{labels.quote}</SectionLink>
                </Button>
              )}
              {isShown(site, 'profile') && (
                <Button asChild size="large">
                  <SectionLink section="profile">{text.profileButton}</SectionLink>
                </Button>
              )}
            </div>
          </div>
        </div>
        <MotorStage site={site} />
      </section>
      <SectionsInOrder site={site} sections={sections} />
    </div>
  );
}
