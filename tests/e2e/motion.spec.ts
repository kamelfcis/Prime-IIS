import { expect, test, type Page } from '@playwright/test';
import { open, openTemplate, TEMPLATES } from './helpers';

/** Parts that wait below the screen until someone scrolls to them. */
const waiting = (page: Page) =>
  page.evaluate(
    () => document.getAnimations().filter(({ playState }) => playState === 'paused').length,
  );
const top = (page: Page, id: string) =>
  page.evaluate((id) => document.getElementById(id)?.getBoundingClientRect().top, id);

for (const template of TEMPLATES) {
  test(`${template}: the sections arrive while someone scrolls`, async ({ page }) => {
    await openTemplate(page, template, 'ar', { still: false });
    await expect.poll(() => waiting(page)).toBeGreaterThan(5);
    await page.mouse.move(400, 400);
    await expect(async () => {
      await page.mouse.wheel(0, 300);
      expect(await waiting(page)).toBe(0);
    }).toPass({ intervals: [50], timeout: 20_000 });
    // Nothing stays behind that could hide or move a part
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll('main section[id] *')]
            .filter((el) => el.checkVisibility() && getComputedStyle(el).opacity === '0')
            .map((el) => el.outerHTML.slice(0, 80)),
        ),
      )
      .toEqual([]);
  });

  test(`${template}: everything is there at once with reduced motion`, async ({ page }) => {
    await openTemplate(page, template, 'en');
    expect(await waiting(page)).toBe(0);
  });
}

test('the menu glides to a section, and the back button returns at once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTemplate(page, 'a', 'en', { still: false });
  const menu = page.getByRole('banner').getByRole('navigation');
  const target = (await top(page, 'brands')) ?? 0;

  // Every position on the way, from inside the page
  await page.evaluate(() => {
    const seen = new Set<number>();
    Object.assign(window, { seen });
    window.addEventListener('scroll', () => seen.add(Math.round(window.scrollY)));
  });
  await menu.getByRole('link', { name: 'Brands' }).click();
  const header = await page.getByRole('banner').evaluate((el) => el.getBoundingClientRect().height);
  await expect
    .poll(async () => Math.abs(((await top(page, 'brands')) ?? 0) - header))
    .toBeLessThan(3);
  const steps = await page.evaluate(() => (window as unknown as { seen: Set<number> }).seen.size);
  expect(steps, `positions on the way over ${target} px`).toBeGreaterThan(5);

  await expect(page.locator('#brands')).toBeFocused();
  await expect(menu.getByRole('link', { name: 'Brands' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await expect(page).toHaveURL(/#brands$/);

  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await expect(menu.locator('[aria-current]')).toHaveCount(0);
});

test('a jump with reduced motion does not glide', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openTemplate(page, 'a', 'en');
  await page.getByRole('banner').getByRole('link', { name: 'Brands' }).click();
  await expect(page.locator('#brands')).toBeFocused();
  const positions = await page.evaluate(async () => {
    const first = window.scrollY;
    await new Promise((done) => setTimeout(done, 300));
    return [first, window.scrollY];
  });
  expect(positions[0]).toBeGreaterThan(0);
  expect(positions[1]).toBe(positions[0]);
});

test('the printed page is complete', async ({ page }) => {
  await open(page, '/en');
  await expect.poll(() => waiting(page)).toBeGreaterThan(5);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  expect(await waiting(page)).toBe(0);
});

test('the header stays at the top', async ({ page }) => {
  await open(page, '/en');
  await page.locator('#profile').scrollIntoViewIfNeeded();
  await expect(page.getByRole('banner')).toBeInViewport();
});
