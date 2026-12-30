import { cn } from '@prime/design-system';
import type { SitePicture, SiteSnapshot } from '@prime/shared';
import type { ComponentProps, ReactNode } from 'react';

const SPACE = {
  xl: 'py-[clamp(74px,8.33vw,120px)]',
  l: 'py-[clamp(69px,7.78vw,112px)]',
  m: 'py-[clamp(62px,7vw,100px)]',
  s: 'py-[clamp(55px,6.11vw,88px)]',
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
      <div className={cn('page-container flex flex-col gap-12', innerClassName)}>{children}</div>
    </section>
  );
}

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

export function BrandNames({
  brands,
  notice,
}: {
  brands: SiteSnapshot['brands'];
  notice: ReactNode;
}) {
  return (
    <>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] border-y">
        {brands.map(({ id, name, logo }) => (
          <li
            key={id}
            lang="en"
            dir="ltr"
            className="flex items-center justify-center px-4 py-10 text-center font-display text-[34px] leading-[1.1] font-semibold wrap-anywhere"
          >
            {logo ? (
              // Logos are made for white paper, so they also get it in the dark template
              <Picture
                picture={logo}
                alt={name}
                sizes="180px"
                className="h-16 w-45 bg-white object-contain p-2"
              />
            ) : (
              name
            )}
          </li>
        ))}
      </ul>
      <Text className="max-w-190 text-[15px] text-steel-600 dark:text-navy-300">{notice}</Text>
    </>
  );
}
