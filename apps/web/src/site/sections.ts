import type { HomeSection, SiteSnapshot } from '@prime/shared';

/** The dashboard can hide a section. Links to it disappear too. */
export const isShown = (site: SiteSnapshot, section: HomeSection) =>
  !site.hiddenSections.includes(section);

/** Continues at a section, for keyboards and screen readers too. */
export function goToSection(id: string): void {
  const section = document.getElementById(id);
  if (!section) return;
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
  section.scrollIntoView();
}
