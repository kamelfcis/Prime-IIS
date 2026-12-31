import { cva, type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { Slot } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

export const buttonVariants = cva(
  [
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-md border font-semibold whitespace-nowrap',
    'transition-colors duration-(--duration-fast)',
    'disabled:opacity-40 aria-disabled:opacity-40 [&_svg]:size-5 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        primary:
          'border-primary bg-primary text-primary-foreground not-disabled:hover:border-primary-hover not-disabled:hover:bg-primary-hover not-disabled:active:border-orange-600 not-disabled:active:bg-orange-600',
        /** The website: white on a deeper orange. The text must stay large and bold to be readable. */
        action: 'border-0 button-raised button-action',
        whatsapp: 'border-0 button-raised button-whatsapp',
        outline:
          'border-input bg-transparent text-foreground not-disabled:hover:border-foreground not-disabled:hover:bg-accent not-disabled:active:bg-border',
        dark: 'border-foreground bg-foreground text-background not-disabled:hover:bg-navy-700 not-disabled:active:bg-navy-600 dark:not-disabled:hover:bg-steel-100 dark:not-disabled:active:bg-steel-200',
        ghost:
          'border-transparent bg-transparent text-foreground not-disabled:hover:bg-accent not-disabled:active:bg-border',
        destructive:
          'border-destructive bg-destructive text-white not-disabled:hover:opacity-90 not-disabled:active:opacity-80',
        'destructive-ghost':
          'border-transparent bg-transparent text-destructive not-disabled:hover:bg-status-no-surface',
      },
      size: {
        default: 'min-h-(--control) px-4 text-small',
        large: 'min-h-13 rounded-sm px-6.5 text-body',
        site: 'min-h-14 rounded-[12px] px-6 text-body',
        icon: 'size-(--control) p-0',
      },
    },
    compoundVariants: [
      {
        variant: ['action', 'whatsapp'],
        size: 'site',
        className: 'text-[19px] font-bold',
      },
    ],
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

export type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Gives the look to the child, for example a link. */
    asChild?: boolean;
    /** Shows a spinner and blocks a second click. */
    loading?: boolean;
  };

export function Button({
  variant,
  size,
  asChild = false,
  loading = false,
  className,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
