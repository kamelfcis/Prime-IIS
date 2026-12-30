import type { OrderedSection, SiteSnapshot } from '@prime/shared';
import { Fragment, type ReactNode } from 'react';
import { isShown } from '../site/sections';

export type Sections = Record<OrderedSection, ReactNode>;

/** The dashboard decides which sections a template shows, and in which order. */
export function SectionsInOrder({ site, sections }: { site: SiteSnapshot; sections: Sections }) {
  return site.sectionOrder
    .filter((section) => isShown(site, section))
    .map((section) => <Fragment key={section}>{sections[section]}</Fragment>);
}
