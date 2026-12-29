import { expect, test } from '@playwright/test';
import { GALLERY, open, openAdmin } from './helpers';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

for (const language of ['ar', 'en'] as const) {
  test(`website, ${language}`, async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await open(page, `/${language}`);
    await expect(page).toHaveScreenshot(`site-${language}-1440.png`, { fullPage: true });
    await page.setViewportSize(PHONE);
    await expect(page).toHaveScreenshot(`site-${language}-390.png`);
    await page.getByRole('banner').getByRole('button').click();
    await expect(page).toHaveScreenshot(`site-${language}-390-menu.png`);
  });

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

test('wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1300 });
  await open(page, '/en');
  await expect(page).toHaveScreenshot('site-en-2560.png');
});
