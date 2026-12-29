import { cva, type VariantProps } from 'class-variance-authority';
import type { ReactNode } from 'react';

const badge = cva(
  'inline-flex min-h-6.5 items-center rounded-md px-2.5 text-caption font-semibold whitespace-nowrap',
  {
    variants: {
      status: {
        neutral: 'bg-status-neutral-surface text-status-neutral',
        new: 'bg-status-new-surface text-status-new',
        wait: 'bg-status-wait-surface text-status-wait',
        ok: 'bg-status-ok-surface text-status-ok',
        no: 'bg-status-no-surface text-status-no',
      },
    },
    defaultVariants: { status: 'neutral' },
  },
);

/** The text must carry the meaning. Colour only supports it. */
export function Badge({ status, children }: VariantProps<typeof badge> & { children: ReactNode }) {
  return <span className={badge({ status })}>{children}</span>;
}
