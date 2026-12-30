import { TEMPLATE_IDS, type SiteOf, type TemplateId } from '@prime/shared';
import { lazy, type ComponentType } from 'react';

export type TemplateProps<Id extends TemplateId> = { site: SiteOf<Id> };
type Template = {
  /** The header lies on a dark picture. */
  tone: 'light' | 'dark';
  Home: ComponentType<{ site: never }>;
};

/** The only list of templates. Each one is a separate download, so visitors load a single design. */
export const TEMPLATES: Record<TemplateId, Template> = {
  a: { tone: 'light', Home: lazy(() => import('./a/HomeA')) },
  b: { tone: 'dark', Home: lazy(() => import('./b/HomeB')) },
  c: { tone: 'light', Home: lazy(() => import('./c/HomeC')) },
};
export const FALLBACK: TemplateId = 'a';

export const isTemplateId = (id: unknown): id is TemplateId =>
  TEMPLATE_IDS.some((known) => known === id);
