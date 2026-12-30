import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  GALLERY,
  layoutFaults,
  open,
  openAdmin,
  openLogin,
  openPictures,
  openPreview,
  openTemplate,
  WIDTHS,
} from './helpers';

const PAGES: Record<string, (page: Page, language: 'ar' | 'en') => Promise<void>> = {
  homepage: (page, language) => open(page, `/${language}`),
  'template A': (page, language) => openTemplate(page, 'a', language),
  'template B': (page, language) => openTemplate(page, 'b', language),
  'template C': (page, language) => openTemplate(page, 'c', language),
  'page not found': (page, language) => open(page, `/${language}/missing`),
  overview: (page, language) => openAdmin(page, '', language),
  'dashboard screen': (page, language) => openAdmin(page, '/quotations', language),
  'collapsed sidebar': (page, language) => openAdmin(page, '/services', language, 'collapsed'),
  'sign-in': (page, language) => openLogin(page, language),
  'website templates': (page, language) => openAdmin(page, '/templates', language),
  'template preview': (page, language) => openPreview(page, language),
  pictures: (page, language) => openPictures(page, language),
  'picture details': (page, language) => openPictures(page, language, true),
  users: (page, language) => openAdmin(page, '/users', language),
  'audit log': (page, language) => openAdmin(page, '/audit', language),
  account: (page, language) => openAdmin(page, '/account', language),
  gallery: (page, language) => open(page, `${GALLERY}/${language}`),
};

for (const [name, visit] of Object.entries(PAGES)) {
  for (const language of ['ar', 'en'] as const) {
    test(`${name}, ${language}: fits all ${WIDTHS.length} widths`, async ({ page }) => {
      await visit(page, language);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expect.poll(() => layoutFaults(page), { message: `${width} px` }).toEqual([]);
      }
    });

    test(`${name}, ${language}: no accessibility faults`, async ({ page }) => {
      await visit(page, language);
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
      }
    });
  }
}
