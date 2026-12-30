import { expect, test } from '@playwright/test';
import { expectAtEdge, openAdmin } from './helpers';

test('reaches the real API', async ({ page }) => {
  await openAdmin(page, '', 'ar');
  const numbers = page.getByRole('list', { name: 'أرقام' });
  await expect(numbers.getByRole('link', { name: /9\s*خدمات ظاهرة\s*من 9/ })).toBeVisible();
});

test('sidebar collapses, shows names on hover, and stays collapsed', async ({ page }) => {
  await openAdmin(page, '/services', 'en');
  const sidebar = page.getByRole('complementary');
  await expect(sidebar).toHaveCSS('width', '252px');

  await page.getByRole('button', { name: 'Collapse menu' }).click();
  await expect(sidebar).toHaveCSS('width', '76px');
  await sidebar.getByRole('link', { name: 'Brands' }).hover();
  await expect(page.getByRole('tooltip')).toHaveText('Brands');

  await page.reload();
  await expect(sidebar).toHaveCSS('width', '76px');
  await expect(sidebar.getByRole('link', { name: 'Services' })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

for (const [language, side] of [
  ['ar', 'right'],
  ['en', 'left'],
] as const) {
  test(`sidebar is on the ${side} in ${language}`, async ({ page }) => {
    await openAdmin(page, '', language);
    const box = await page.getByRole('complementary').boundingBox();
    expect(box?.x).toBe(side === 'left' ? 0 : 1280 - 252);
  });

  test(`phone drawer, ${language}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await openAdmin(page, '', language);
    await expect(page.getByRole('complementary')).toHaveCount(0);
    const button = page.getByRole('banner').getByRole('button').first();
    const drawer = page.getByRole('dialog');

    await button.click();
    await expect(drawer).toBeVisible();
    await expectAtEdge(page, drawer, side);

    // The last item can be reached on a short screen
    await drawer.getByRole('link').last().scrollIntoViewIfNeeded();
    await expect(drawer.getByRole('link').last()).toBeInViewport();

    // A tap on the backdrop closes it
    await page.mouse.click(side === 'left' ? 365 : 10, 300);
    await expect(drawer).toBeHidden();

    await button.click();
    await page.keyboard.press('Escape');
    await expect(drawer).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await drawer.getByRole('link').nth(3).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/\/admin\/quotations$/);
    await expect(page.locator('#content')).toBeFocused();
  });
}

test('tablet shows icons and offers the full menu', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1100 });
  await openAdmin(page, '', 'en');
  await expect(page.getByRole('complementary')).toHaveCSS('width', '76px');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Audit log' })).toBeVisible();
});

test('language choice survives a reload', async ({ page }) => {
  await openAdmin(page, '/media', 'ar');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pictures');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
