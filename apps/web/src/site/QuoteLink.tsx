import type { ComponentProps } from 'react';
import { isShown } from './sections';
import { useSite } from './site-data';

/** Leads to the quotation form. While the form is hidden, only the content stays. */
export function QuoteLink({
  children,
  className,
}: Pick<ComponentProps<'a'>, 'children' | 'className'>) {
  return isShown(useSite(), 'quote') ? (
    <a href="#quote" className={className}>
      {children}
    </a>
  ) : (
    <div className={className}>{children}</div>
  );
}
