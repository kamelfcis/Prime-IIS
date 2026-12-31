import { expect, test } from '@playwright/test';
import {
  GALLERY,
  open,
  openAdmin,
  openEditor,
  openEmployee,
  openLogin,
  openOverview,
  openPictures,
  openProfile,
  openQuotation,
  openTemplate,
  TEMPLATES,
} from './helpers';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

for (const language of ['ar', 'en'] as const) {
  test(`website, ${language}`, async ({ page }) => {
    await page.setViewportSize(PHONE);
    await open(page, `/${language}`);
    await page.getByRole('banner').getByRole('button').click();
    await expect(page).toHaveScreenshot(`site-${language}-390-menu.png`);
  });

  for (const template of TEMPLATES) {
    test(`template ${template}, ${language}`, async ({ page }) => {
      for (const size of [DESKTOP, PHONE]) {
        await page.setViewportSize(size);
        await openTemplate(page, template, language);
        await expect(page).toHaveScreenshot(`site-${template}-${language}-${size.width}.png`, {
          fullPage: true,
        });
      }
    });
  }

  test(`dashboard, ${language}`, async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await openAdmin(page, '/services', language);
    await expect(page).toHaveScreenshot(`admin-${language}-1440.png`);
    await page.getByRole('banner').getByRole('button').first().click();
    await page.mouse.move(700, 700);
    await expect(page).toHaveScreenshot(`admin-${language}-1440-collapsed.png`);
    await page.setViewportSize({ width: 820, height: 1100 });
    await expect(page).toHaveScreenshot(`admin-${language}-820.png`);
    await page.setViewportSize(PHONE);
    await page.getByRole('banner').getByRole('button').first().click();
    await expect(page).toHaveScreenshot(`admin-${language}-390-menu.png`);
  });

  test(`sign-in, ${language}`, async ({ page }) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await openLogin(page, language);
      await expect(page).toHaveScreenshot(`login-${language}-${size.width}.png`);
    }
  });

  test(`pictures, ${language}`, async ({ page }) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await openPictures(page, language);
      await expect(page).toHaveScreenshot(`pictures-${language}-${size.width}.png`);
      await page.getByRole('button', { name: /motor\.jpg/ }).click();
      await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
      await expect(page).toHaveScreenshot(`picture-details-${language}-${size.width}.png`);
    }
  });

  test(`website templates, ${language}`, async ({ page }) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await openAdmin(page, '/templates', language);
      await expect(page.getByText(/آخر نشر|Last published/)).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveScreenshot(`templates-${language}-${size.width}.png`, {
        fullPage: true,
        // The time of the publication
        mask: [page.getByText(/آخر نشر|Last published/)],
      });
    }
  });

  test(`print and sales, ${language}`, async ({ page }) => {
    // Numbers, dates and versions grow with every test
    const heading = page.getByRole('heading', { level: 1 });
    await page.setViewportSize(DESKTOP);
    await openQuotation(page, language);
    const mask = [heading, page.locator('iframe'), page.getByRole('main').locator('time, li bdi')];
    await expect(page).toHaveScreenshot(`quotation-${language}-1440.png`, { mask });
    await page.setViewportSize(PHONE);
    await expect(page).toHaveScreenshot(`quotation-${language}-390.png`, { mask });

    await openProfile(page, language, { isNew: true });
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveScreenshot(`profile-${language}-${size.width}.png`, {
        mask: [page.getByRole('main').getByRole('combobox')],
      });
    }
    await page.setViewportSize(DESKTOP);
    await openEmployee(page, language);
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveScreenshot(`cards-${language}-${size.width}.png`);
    }
  });

  test(`overview, ${language}`, async ({ page }) => {
    await openOverview(page, language);
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await expect(page).toHaveScreenshot(`overview-${language}-${size.width}.png`, {
        fullPage: true,
      });
    }
  });

  for (const [name, path] of Object.entries({
    services: '/services?item=service-spare-parts',
    products: '/products?item=category-electrical-motors',
    content: '/content',
    'template-texts': '/content?tab=template&template=b',
    settings: '/settings',
    seo: '/settings?tab=seo',
  })) {
    test(`${name}, ${language}`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await openEditor(page, path, language);
      await page.waitForLoadState('networkidle');
      for (const size of [DESKTOP, PHONE]) {
        // On a phone, the form of an entry opens in a window
        await page.setViewportSize(size);
        await expect(page).toHaveScreenshot(`${name}-${language}-${size.width}.png`, {
          // Pages full of small text differ a little more between two systems
          maxDiffPixelRatio: size === PHONE ? 0.05 : 0.02,
        });
      }
    });
  }

  test(`users, ${language}`, async ({ page }) => {
    // The list changes while other tests run, so this one is invented
    const user = { mustChangePassword: false, status: 'active', lastLoginAt: null };
    await page.route('**/v1/users', (route) =>
      route.fulfill({
        headers: {
          'Access-Control-Allow-Origin': 'http://localhost:5173',
          'Access-Control-Allow-Credentials': 'true',
        },
        json: {
          users: [
            { ...user, id: '1', name: 'Test Owner', email: 'owner@example.com', role: 'owner' },
            {
              ...user,
              id: '2',
              name: 'منى سمير',
              email: 'mona@example.com',
              role: 'sales',
              mustChangePassword: true,
            },
            {
              ...user,
              id: '3',
              name: 'Karim Adel',
              email: 'karim@example.com',
              role: 'editor',
              status: 'disabled',
            },
          ],
        },
      }),
    );
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await openAdmin(page, '/users', language);
      await expect(page).toHaveScreenshot(`users-${language}-${size.width}.png`);
    }
  });

  test(`components, ${language}`, async ({ page }) => {
    for (const size of [DESKTOP, PHONE]) {
      await page.setViewportSize(size);
      await open(page, `${GALLERY}/${language}`);
      await expect(page).toHaveScreenshot(`gallery-${language}-${size.width}.png`, {
        fullPage: true,
      });
    }
  });
}

for (const template of TEMPLATES) {
  test(`wide screen, template ${template}`, async ({ page }) => {
    await page.setViewportSize({ width: 2560, height: 1300 });
    await openTemplate(page, template, 'en');
    await expect(page).toHaveScreenshot(`site-${template}-en-2560.png`);
  });
}
