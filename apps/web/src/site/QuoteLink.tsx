import type { ComponentProps } from 'react';
import { SectionLink } from './SectionLink';
import { isShown } from './sections';
import { useSite } from './site-data';

/** Leads to the quotation form. While the form is hidden, only the content stays. */
export function QuoteLink({
  children,
  className,
}: Pick<ComponentProps<'a'>, 'children' | 'className'>) {
  return isShown(useSite(), 'quote') ? (
    <SectionLink section="quote" className={className}>
      {children}
    </SectionLink>
  ) : (
    <div className={className}>{children}</div>
  );
}
