import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { expectAtEdge, open } from './helpers';

test('opens in Arabic and switches to English', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

test('a deep link opens directly', async ({ page }) => {
  await open(page, '/en/missing/page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

test('does not download the dashboard or the gallery', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (req) => {
    if (req.resourceType() === 'script') scripts.push(req.url());
  });
  await page.goto('/ar', { waitUntil: 'networkidle' });
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => /AdminApp|Gallery/.test(url))).toEqual([]);
  // Only the active design
  expect(scripts.filter((url) => /\/Home[ABC]-/.test(url))).toHaveLength(1);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  expect(scripts.filter((url) => url.includes('AdminApp'))).toHaveLength(1);
});

test('the gallery is not part of the production build', async ({ page }) => {
  await open(page, '/gallery/en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الصفحة غير موجودة');
});

test('skip link jumps over the menu', async ({ page }) => {
  await open(page, '/en');
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.locator('#content')).toBeFocused();
});

for (const language of ['ar', 'en'] as const) {
  test(`mobile menu, ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, `/${language}`);
    const button = page.getByRole('banner').getByRole('button');
    const menu = page.getByRole('dialog');

    await button.click();
    await expect(menu).toBeVisible();
    // It comes from the side of the button
    await expectAtEdge(page, menu, language === 'ar' ? 'left' : 'right');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

    // Focus stays inside, and the page behind does not scroll
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press('Tab');
      expect(await menu.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    }
    await page.mouse.move(language === 'ar' ? 380 : 10, 400);
    await page.mouse.wheel(0, 600);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    // A choice closes the menu and goes to the section
    await button.click();
    await menu.getByRole('link').nth(2).click();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL(/#brands$/);
    await expect(page.locator('#brands')).toBeFocused();
    await expect(page.locator('#brands')).toBeInViewport();
  });
}

test('the menu does not lock the page when the window grows', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await open(page, '/en');
  await page.getByRole('banner').getByRole('button', { name: 'Menu' }).click();
  await page.setViewportSize({ width: 1440, height: 800 });
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.mouse.move(700, 500);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/en');
  await page.getByRole('banner').getByRole('button').click();
  const seconds = await page
    .getByRole('dialog')
    .evaluate((el) => parseFloat(getComputedStyle(el).animationDuration));
  expect(seconds).toBeLessThan(0.001);
});
