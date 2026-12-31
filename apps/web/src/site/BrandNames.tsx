import { Button, cn } from '@prime/design-system';
import type { SitePicture, SiteSnapshot } from '@prime/shared';
import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useText } from '../lib/i18n';
import { SITE_TEXT } from './texts';
import { Picture, Text } from './ui';

type Brands = SiteSnapshot['brands'];
/** Every logo covers about the same area, so a wide one does not look smaller than a compact one. */
const LOGO_AREA = 5000;
const USUAL_RATIO = 4;
const SECONDS_PER_BRAND = 8;

function logoWidth({ width, height }: SitePicture): number {
  return Math.round(Math.sqrt(LOGO_AREA * (width && height ? width / height : USUAL_RATIO)));
}

function Row({ brands, isCopy = false }: { brands: Brands; isCopy?: boolean }) {
  return (
    <ul aria-hidden={isCopy || undefined} className="brand-row">
      {brands.map(({ id, name, logo }) => (
        <li
          key={id}
          lang="en"
          className={cn(
            'flex h-24 w-46 shrink-0 items-center justify-center rounded-sm border px-5 text-center sm:h-30 sm:w-60',
            // Logos are made for white paper, so they also get it in the dark template
            logo ? 'border-steel-200 bg-white' : 'bg-background',
          )}
        >
          {logo ? (
            <span className="max-sm:max-w-[82%]" style={{ width: logoWidth(logo) }}>
              <Picture picture={logo} alt={name} sizes="240px" className="h-auto w-full" />
            </span>
          ) : (
            <span className="font-display text-[22px] leading-[1.15] font-semibold sm:text-[27px]">
              {name}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The brands pass by without an end: a copy follows the list and takes its place. */
export function BrandNames({ brands, notice }: { brands: Brands; notice: ReactNode }) {
  const text = useText(SITE_TEXT);
  const [isPaused, setIsPaused] = useState(false);
  const belt = useRef<HTMLDivElement>(null);
  // Movement that nobody sees only costs battery
  const [isSeen, setIsSeen] = useState(false);
  useEffect(() => {
    if (!belt.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      setIsSeen(entry?.isIntersecting ?? true);
    });
    observer.observe(belt.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div
        ref={belt}
        dir="ltr"
        className="brand-belt max-sm:-mx-[clamp(20px,5vw,80px)]"
        data-paused={isPaused || !isSeen || undefined}
        style={{ '--belt-time': `${brands.length * SECONDS_PER_BRAND}s` } as React.CSSProperties}
      >
        <Row brands={brands} />
        <Row brands={brands} isCopy />
      </div>
      <div className="flex items-center justify-between gap-6">
        <Text className="max-w-190 text-[14px] sm:text-[15px] text-steel-600 dark:text-navy-300">
          {notice}
        </Text>
        {/* Anything that moves for longer than five seconds needs a way to stop it */}
        <Button
          size="icon"
          aria-label={isPaused ? text.play : text.pause}
          onClick={() => setIsPaused(!isPaused)}
          className="shrink-0 motion-reduce:hidden"
        >
          {isPaused ? <Play aria-hidden /> : <Pause aria-hidden />}
        </Button>
      </div>
    </>
  );
}
