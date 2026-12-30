import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  GALLERY,
  layoutFaults,
  open,
  openAdmin,
  openCard,
  openEditor,
  openEmail,
  openEmployee,
  openLogin,
  openPictures,
  openPreview,
  openProfile,
  openProfileRequest,
  openQuotation,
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
  'business cards': (page, language) => openEmployee(page, language),
  'digital card': (page, language) => openCard(page, language),
  'company profile': (page, language) => openProfile(page, language),
  'profile requests': (page, language) => openAdmin(page, '/profile-requests', language),
  'a profile request': (page, language) => openProfileRequest(page, language),
  'link to a document': (page, language) => open(page, `/document/key?lang=${language}`),
  'an email': (page, language) => openEmail(page, language),
  'collapsed sidebar': (page, language) => openAdmin(page, '/services', language, 'collapsed'),
  'sign-in': (page, language) => openLogin(page, language),
  services: (page, language) => openEditor(page, '/services?item=service-spare-parts', language),
  products: (page, language) => openEditor(page, '/products', language),
  'new product': (page, language) => openEditor(page, '/products?tab=products&item=new', language),
  brands: (page, language) => openEditor(page, '/brands?item=new', language),
  'pages and text': (page, language) => openEditor(page, '/content', language),
  'template texts': (page, language) => openEditor(page, '/content?tab=template', language),
  'privacy text': (page, language) => openEditor(page, '/content?tab=privacy', language),
  settings: (page, language) => openEditor(page, '/settings', language),
  'social links': (page, language) => openEditor(page, '/settings?tab=social', language),
  'search engines': (page, language) => openEditor(page, '/settings?tab=seo', language),
  requests: (page, language) => openAdmin(page, '/requests', language),
  quotations: (page, language) => openAdmin(page, '/quotations', language),
  'a quotation': (page, language) => openQuotation(page, language),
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
