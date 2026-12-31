import { Button, cn } from '@prime/design-system';
import { useId, useState } from 'react';
import { useText, type Texts } from '../../lib/i18n';
import { BrandNames } from '../../site/BrandNames';
import { ProfileSection } from '../../site/ProfileSection';
import { QuoteSection } from '../../site/QuoteSection';
import { SectionLink } from '../../site/SectionLink';
import { isShown } from '../../site/sections';
import { SITE_TEXT } from '../../site/texts';
import { Heading, Picture, Section, Text } from '../../site/ui';
import { SectionsInOrder, type Sections } from '../SectionsInOrder';
import type { TemplateProps } from '../registry';
import { MotorDrawing } from './MotorDrawing';

const TEXT: Texts<{
  drawing: string;
  service: string;
  covers: string;
  availability: string;
  core: string;
  on_request: string;
}> = {
  ar: {
    drawing: 'مقطع في محرك كهربائي مع عضو دوار',
    service: 'الخدمة',
    covers: 'ما تشمله',
    availability: 'التوفر',
    core: 'خدمة أساسية',
    on_request: 'عند الطلب',
  },
  en: {
    drawing: 'Cross-section of an electric motor with a turning rotor',
    service: 'Service',
    covers: 'What it covers',
    availability: 'Availability',
    core: 'Core service',
    on_request: 'On request',
  },
};
const MAINS_FREQUENCY = 50;
/** A motor with 4 poles turns 30 times per minute for each hertz. */
const RPM_PER_HERTZ = 30;

function Reading({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <div className="flex-[1_1_120px] border-t border-navy-500 pt-3.5">
      <p
        dir="ltr"
        className="font-display text-[clamp(34px,9vw,44px)] leading-none whitespace-nowrap font-semibold tabular-nums rtl:text-end"
      >
        {value}
        <span className="text-[18px] font-medium text-navy-300"> {unit}</span>
      </p>
      <p className="mt-2 text-[15px] text-navy-200">{label}</p>
    </div>
  );
}

function Hero({ site }: TemplateProps<'c'>) {
  const { presentation: text } = site;
  const labels = useText(SITE_TEXT);
  const own = useText(TEXT);
  const id = useId();
  const [frequency, setFrequency] = useState(MAINS_FREQUENCY);
  return (
    <section className="bg-secondary pt-4 md:pt-6">
      <div className="page-container grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col justify-between gap-12 border bg-background p-[clamp(28px,4vw,56px)]">
          <Heading as="h1" size="hero-c" className="enter-slide">
            {/* Each sentence starts its own line, on wide screens too */}
            {text.heroTitle.split(/(?<=\.)\s+/).map((sentence) => (
              <span key={sentence} className="block text-balance">
                {sentence}{' '}
              </span>
            ))}
          </Heading>
          <div className="enter-slide flex flex-col gap-6.5">
            <Text className="text-[20px]">{text.heroBody}</Text>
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
        <div className="on-dark flex flex-col justify-between gap-6.5 bg-navy-900 p-[clamp(24px,3vw,40px)] text-white">
          <MotorDrawing frequency={frequency} label={own.drawing} />
          <div className="flex flex-col gap-3">
            <label htmlFor={id} className="text-[18px] font-semibold">
              {text.dragLabel}
            </label>
            <input
              id={id}
              dir="ltr"
              type="range"
              min={0}
              max={60}
              value={frequency}
              onChange={(event) => setFrequency(Number(event.target.value))}
              className="h-11 w-full accent-primary"
            />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-4.5">
            <Reading value={frequency} unit="Hz" label={text.outputLabel} />
            <Reading value={frequency * RPM_PER_HERTZ} unit="rpm" label={text.speedLabel} />
          </div>
        </div>
      </div>
    </section>
  );
}

function EquipmentFinder({ site }: TemplateProps<'c'>) {
  const { presentation: text, categories } = site;
  const [selectedId, setSelectedId] = useState(categories[0]?.id);
  const selected = categories.find(({ id }) => id === selectedId) ?? categories[0];
  if (!selected) return null;
  return (
    <div className="border bg-background">
      <div className="grid grid-cols-2 border-b lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
        {categories.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === selected.id}
            onClick={() => setSelectedId(id)}
            className={cn(
              'min-h-15 border-e px-4.5 py-2.5 text-[17px] font-semibold -outline-offset-3 transition-colors duration-(--duration-base) last:border-e-0 hover:inset-shadow-[0_-4px_0_var(--primary)] max-lg:nth-[-n+2]:border-b',
              id === selected.id && 'bg-navy-900 text-white',
            )}
          >
            {name}
          </button>
        ))}
      </div>
      <div aria-live="polite" className="grid grid-cols-1 lg:grid-cols-2">
        <Picture
          key={selected.id}
          picture={selected.picture}
          alt=""
          sizes="(min-width: 1024px) 50vw, 100vw"
          className="h-[clamp(220px,56vw,460px)] w-full object-cover"
        />
        <div className="flex flex-col justify-center gap-4.5 px-[clamp(20px,4vw,52px)] py-8 lg:py-11">
          <Heading as="h3" size="block">
            {selected.name}
          </Heading>
          <Text className="text-steel-600">{selected.description}</Text>
          {selected.quoteNeeds.length > 0 && (
            <>
              <p className="mt-2 text-[17px] font-semibold">{text.needsTitle}</p>
              <ul>
                {selected.quoteNeeds.map((need) => (
                  <li key={need} className="border-t py-3.25 text-[17px]">
                    {need}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Availability({ value }: { value: 'core' | 'on_request' }) {
  const text = useText(TEXT);
  return (
    <span
      className={cn(
        'inline-block rounded-sm px-2.75 py-1.25 text-[15px] font-medium',
        value === 'core' ? 'bg-navy-100 text-navy-900' : 'bg-orange-50 text-orange-700',
      )}
    >
      {text[value]}
    </span>
  );
}

/** A table with room for it, and a list on phones. */
function ServiceTable({ services }: { services: TemplateProps<'c'>['site']['services'] }) {
  const text = useText(TEXT);
  const { service, covers, availability } = text;
  return (
    <>
      <table className="w-full border-separate border-spacing-0 text-[17px] max-md:hidden">
        <thead>
          <tr className="bg-navy-900 text-[16px] text-white">
            {[service, covers, availability].map((title, index) => (
              <th
                key={title}
                scope="col"
                className={cn('px-5 py-4 text-start font-semibold', ['w-[34%]', 'w-[46%]'][index])}
              >
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {services.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="border-b px-5 py-4.5 text-start font-semibold">
                {row.name}
              </th>
              <td className="border-b px-5 py-4.5 text-steel-600">{row.description}</td>
              <td className="border-b px-5 py-4.5">
                <Availability value={row.availability} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="border-t-4 border-t-navy-900 md:hidden">
        {services.map((row) => (
          <li key={row.id} className="flex flex-col items-start gap-2 border-b py-4.5">
            <h3 className="text-[17px] font-semibold">{row.name}</h3>
            <Text className="text-[16.5px] text-steel-600">{row.description}</Text>
            <Availability value={row.availability} />
          </li>
        ))}
      </ul>
    </>
  );
}

/** Template C, Engineering Technology: technical, with a drive frequency to change. */
export default function HomeC({ site }: TemplateProps<'c'>) {
  const { presentation: text, texts, services, brands } = site;
  const sections: Sections = {
    products: (
      <Section id="products" space="m" className="bg-secondary">
        <div className="flex max-w-175 flex-col gap-3.5">
          <Heading>{text.productsTitle}</Heading>
          <Text className="text-[19px] text-steel-600">{text.productsBody}</Text>
        </div>
        <EquipmentFinder site={site} />
      </Section>
    ),
    services: (
      <Section id="services" space="m">
        <Heading>{text.servicesTitle}</Heading>
        <ServiceTable services={services} />
        <Text className="text-[16px] text-steel-600">{text.servicesNote}</Text>
      </Section>
    ),
    support: (
      <Section id="support" space="m" className="bg-secondary">
        <div className="grid grid-cols-1 items-start gap-x-16 gap-y-10 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <Heading>{text.processTitle}</Heading>
            <Text className="text-steel-600">{text.processBody}</Text>
          </div>
          <ol>
            {text.steps.map((step, index) => (
              <li key={step} className="flex gap-5 border-t py-4.5">
                <span
                  aria-hidden
                  className="w-7 shrink-0 font-display text-[28px] leading-[1.1] font-bold text-primary-text"
                >
                  {index + 1}
                </span>
                <span className="text-[18px] leading-normal">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      </Section>
    ),
    brands: (
      <Section id="brands" space="m">
        <Heading>{text.brandsTitle}</Heading>
        <BrandNames brands={brands} notice={texts['brands.notice']} />
      </Section>
    ),
    quote: <QuoteSection />,
    profile: <ProfileSection />,
  };

  return (
    <>
      <Hero site={site} />
      <SectionsInOrder site={site} sections={sections} />
    </>
  );
}
