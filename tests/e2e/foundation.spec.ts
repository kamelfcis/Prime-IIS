import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the website opens in Arabic and switches to English', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Website under construction');
});

test('a deep link opens directly', async ({ page }) => {
  await page.goto('/en/missing/page');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Page not found');
});

test('the dashboard reaches the real API', async ({ page }) => {
  await page.goto('/admin');
  await expect(page.getByRole('status')).toContainText('الـ API يعمل');
});

test('dashboard code is not downloaded with the website', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (req) => {
    if (req.resourceType() === 'script') scripts.push(req.url());
  });
  await page.goto('/ar', { waitUntil: 'networkidle' });
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((url) => url.includes('AdminPage'))).toEqual([]);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  expect(scripts.filter((url) => url.includes('AdminPage'))).toHaveLength(1);
});

for (const path of ['/ar', '/en', '/admin']) {
  test(`${path} has no accessibility faults or sideways scrolling at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
