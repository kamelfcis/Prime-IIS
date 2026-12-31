import { cn } from '@prime/design-system';
import type { SitePicture } from '@prime/shared';
import type { ComponentProps } from 'react';

const SPACE = {
  xl: 'py-[clamp(60px,8.33vw,120px)]',
  l: 'py-[clamp(56px,7.78vw,112px)]',
  m: 'py-[clamp(52px,7vw,100px)]',
  s: 'py-[clamp(48px,6.11vw,88px)]',
} as const;

/** One band of the page. The id is the target of the menu links. */
export function Section({
  space = 'l',
  className,
  innerClassName,
  children,
  ...props
}: ComponentProps<'section'> & { space?: keyof typeof SPACE; innerClassName?: string }) {
  return (
    <section className={cn('text-foreground', SPACE[space], className)} {...props}>
      <div className={cn('page-container flex flex-col gap-8 sm:gap-12', innerClassName)}>
        {children}
      </div>
    </section>
  );
}

/** On phones, a list of tiles becomes one row to swipe through. The next tile looks in from the side. */
export const SWIPE_ROW =
  'swipe-row max-sm:flex max-sm:gap-3.5 max-sm:*:w-[78vw] max-sm:*:shrink-0 max-sm:*:snap-start';

const SIZES = {
  section: 'text-section',
  statement: 'text-statement',
  strong: 'text-strong',
  profile: 'text-profile',
  block: 'text-block',
  'tile-a': 'text-tile-a',
  'tile-b': 'text-tile-b',
  item: 'text-item',
  'hero-a': 'text-hero-a',
  'hero-b': 'text-hero-b',
  'hero-c': 'text-hero-c',
} as const;

/** Arabic letters are taller, so they get more room between lines and no negative spacing. */
export function Heading({
  as: Tag = 'h2',
  size = 'section',
  className,
  ...props
}: ComponentProps<'h2'> & { as?: 'h1' | 'h2' | 'h3'; size?: keyof typeof SIZES }) {
  return (
    // The content comes with the props

    <Tag
      className={cn(
        'leading-[1.06] text-balance rtl:leading-[1.35]',
        ['tile-a', 'tile-b', 'item'].includes(size)
          ? 'font-semibold'
          : 'font-bold tracking-[-0.012em] rtl:tracking-normal',
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

export function Text({ className, ...props }: ComponentProps<'p'>) {
  return (
    <p
      className={cn('text-[18px] leading-[1.55] text-pretty rtl:leading-[1.75]', className)}
      {...props}
    />
  );
}

/** A picture from the library in the size that fits. Without one, an even surface keeps the place. */
export function Picture({
  picture,
  alt,
  sizes,
  priority = false,
  className,
}: {
  picture: SitePicture | null | undefined;
  /** Empty when the text beside it already says the same. */
  alt?: string;
  sizes: string;
  /** For the first screen only. */
  priority?: boolean;
  className?: string;
}) {
  if (!picture) return <div aria-hidden className={cn('bg-navy-800', className)} />;
  return (
    <img
      src={picture.url}
      srcSet={picture.sources.map(({ url, width }) => `${url} ${width}w`).join(', ') || undefined}
      sizes={picture.sources.length ? sizes : undefined}
      alt={alt ?? picture.alt}
      width={picture.width ?? undefined}
      height={picture.height ?? undefined}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      className={className}
    />
  );
}
