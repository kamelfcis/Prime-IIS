import type { HomeSection, SiteSnapshot } from '@prime/shared';

/** The lists that a section consists of. Without entries, only its title would remain. */
const listOf = (site: SiteSnapshot, section: HomeSection) => {
  if (section === 'services') return site.services;
  // Template B also presents the repair work here
  if (section === 'products') return site.template === 'b' ? null : site.categories;
  return section === 'brands' ? site.brands : null;
};
/** The dashboard can hide a section. Links to it disappear too. */
export const isShown = (site: SiteSnapshot, section: HomeSection) =>
  !site.hiddenSections.includes(section) && listOf(site, section)?.length !== 0;

/** Someone who gets dizzy from movement says so in the settings of the device. */
export const wantsStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Continues at a section, for keyboards and screen readers too. */
export function goToSection(id: string, { glide = true } = {}): void {
  const section = document.getElementById(id);
  if (!section) return;
  section.tabIndex = -1;
  section.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: glide && !wantsStillness() ? 'smooth' : 'instant' });
}
