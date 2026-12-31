import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { usePreviewSearch } from './site-data';

/** A link to a section of the page that is open. */
export function SectionLink({
  section,
  ...props
}: Omit<ComponentProps<typeof Link>, 'to'> & { section: string }) {
  return <Link to={{ search: usePreviewSearch(), hash: section }} {...props} />;
}
