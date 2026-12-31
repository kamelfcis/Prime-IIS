import { expect, test, type Page } from '@playwright/test';
import { open, openTemplate, TEMPLATES } from './helpers';

const SECTIONS = ['products', 'services', 'brands', 'support', 'quote', 'profile', 'contact'];
const frames = (page: Page) => {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('motor-frame')) urls.push(request.url());
  });
  return urls;
};

test('all three templates show the same sections and content', async ({ page }) => {
  for (const template of TEMPLATES) {
    await openTemplate(page, template, 'en');
    for (const id of SECTIONS) await expect(page.locator(`#${id}`)).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    for (const name of [
      'Electrical motors',
      'Variable frequency drives',
      'PLCs',
      'Schneider Electric',
    ]) {
      await expect(
        page.getByText(name, { exact: true }).filter({ visible: true }).first(),
      ).toBeVisible();
    }
    for (const name of ['Motor maintenance', 'Electrical commissioning', 'Light revamping']) {
      await expect(
        page.locator('main').getByText(name, { exact: true }).filter({ visible: true }),
      ).toHaveCount(1);
    }
    // Every link of the page leads somewhere
    const lost = await page
      .locator('a[href*="#"]')
      .evaluateAll((links) =>
        links
          .map((link) => (link as HTMLAnchorElement).hash.slice(1))
          .filter((id) => !document.getElementById(id)),
      );
    expect(lost).toEqual([]);
  }
});

test('a wrong preview link shows no content', async ({ page }) => {
  await open(page, '/en?preview=b.9999999999999.x');
  await expect(page.getByText(/preview link has expired/)).toBeVisible();
});

test('a preview keeps its template when the language changes', async ({ page }) => {
  await openTemplate(page, 'b', 'en');
  await page.getByRole('link', { name: 'العربية' }).click();
  await expect(page).toHaveURL(/\/ar\?preview=b\./);
  await expect(page.getByRole('slider')).toBeVisible();
});

test('a link to a section opens at that section', async ({ page }) => {
  await open(page, '/en#quote');
  await expect(page.locator('#quote')).toBeInViewport();
});

test('A: a phone starts with the picture, the part number and WhatsApp', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openTemplate(page, 'a', 'ar');
  const hero = page.locator('main section').first();
  const price = hero.getByRole('button', { name: 'اطلب السعر' });
  const whatsapp = hero.getByRole('link', { name: 'واتساب' });
  await expect(price).toBeInViewport({ ratio: 1 });
  await expect(whatsapp).toBeInViewport({ ratio: 1 });
  await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/\d+$/);
  const [picture, title] = await Promise.all([
    hero.getByRole('img').boundingBox(),
    hero.getByRole('heading', { level: 1 }).boundingBox(),
  ]);
  expect(picture!.y).toBeLessThan(title!.y);
  await hero.getByRole('link', { name: 'المحركات الكهربائية' }).click();
  await expect(page.locator('#products')).toBeInViewport();
});

test('A: the part number continues in the quotation form', async ({ page }) => {
  await openTemplate(page, 'a', 'en');
  await page.getByLabel('Start with a part number or model').fill('6SL3210');
  await page.keyboard.press('Enter');
  await expect(page.locator('#quote')).toBeInViewport();
  await expect(page.getByLabel(/^Part number, model or fault/)).toHaveValue('6SL3210');
});

test('B: the motor opens, and the parts can be chosen with the keyboard', async ({ page }) => {
  const urls = frames(page);
  await openTemplate(page, 'b', 'en', { still: false });
  // The motor closes and opens once by itself
  const slider = page.getByRole('slider');
  await expect.poll(() => slider.inputValue(), { timeout: 15_000 }).toBe('0');
  await expect.poll(() => slider.inputValue(), { timeout: 15_000 }).toBe('23');
  expect(new Set(urls).size).toBe(24);

  const part = page.getByRole('button', { name: 'Stator windings' });
  await expect(part).toHaveAttribute('aria-pressed', 'true');
  const other = page.getByRole('group', { name: 'Motor parts' }).getByRole('button').first();
  await other.focus();
  await page.keyboard.press('Enter');
  await expect(other).toHaveAttribute('aria-pressed', 'true');
  await expect(part).toHaveAttribute('aria-pressed', 'false');

  // The numbers belong to the open motor only
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(slider).toHaveValue('0');
  await expect(part).toBeHidden();
});

for (const [name, prepare] of [
  ['on a phone', (page: Page) => page.setViewportSize({ width: 390, height: 844 })],
  ['with reduced motion', (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' })],
] as const) {
  test(`B: the motor pictures wait for a touch ${name}`, async ({ page }) => {
    const urls = frames(page);
    await prepare(page);
    await openTemplate(page, 'b', 'en', { still: false });
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('slider')).toHaveValue('23');
    expect(urls).toEqual([]);
    await page.getByRole('slider').press('ArrowLeft');
    await expect.poll(() => new Set(urls).size).toBe(24);
    await expect(page.getByRole('slider')).toHaveValue('22');
  });
}

test('B: a picture that does not arrive leaves the one before it', async ({ page }) => {
  await page.route(/motor-frame-10\//, (route) => route.abort());
  await openTemplate(page, 'b', 'en');
  const slider = page.getByRole('slider');
  await slider.fill('11');
  const moving = page.locator('main img[alt=""]').first();
  await expect(moving).toHaveAttribute('src', /motor-frame-11/);
  await slider.fill('10');
  await expect(slider).toHaveValue('10');
  await expect(moving).toHaveAttribute('src', /motor-frame-11/);
});

test('from another page, the menu leads to the section and moves focus there', async ({ page }) => {
  await open(page, '/en/missing');
  await page.getByRole('navigation').getByRole('link', { name: 'Brands' }).click();
  await expect(page.locator('#brands')).toBeInViewport();
  await expect(page.locator('#brands')).toBeFocused();
});

test('C: the speed follows the frequency, and the rotor respects reduced motion', async ({
  page,
}) => {
  await openTemplate(page, 'c', 'en', { still: false });
  const slider = page.getByRole('slider');
  const rotor = page.locator('svg[role=img] g');
  const angle = () => rotor.getAttribute('transform');
  const first = await angle();
  await expect.poll(angle).not.toBe(first);

  await slider.fill('30');
  await expect(page.getByText('900 rpm')).toBeVisible();
  await slider.fill('0');
  await expect(page.getByText('0 rpm', { exact: true })).toBeVisible();

  await slider.fill('50');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const still = await angle();
  await page.waitForTimeout(300);
  expect(await angle()).toBe(still);
});

test('C: a category shows what a quotation needs', async ({ page }) => {
  await openTemplate(page, 'c', 'en');
  const drives = page.getByRole('button', { name: 'Variable frequency drives' });
  await drives.click();
  await expect(drives).toHaveAttribute('aria-pressed', 'true');
  await expect(
    page.getByRole('heading', { level: 3, name: 'Variable frequency drives' }),
  ).toBeVisible();
});

test('pictures are sent in a size that fits', async ({ browser }) => {
  // Screens with more dots rightly take larger pictures
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await openTemplate(page, 'a', 'en');
  const used = await page
    .locator('main img')
    .evaluateAll((images) =>
      images.map((img) => (img as HTMLImageElement).currentSrc.match(/(\d+)\.webp$/)?.[1]),
    );
  expect(used.length).toBeGreaterThan(5);
  expect(used.every((width) => width === '480')).toBe(true);
  await context.close();
});

test('the finished homepage needs neither the API nor scripts', async ({ page, browser }) => {
  await page.route('http://localhost:4000/v1/**', (route) => route.abort());
  await open(page, '/en');
  await expect(page.locator('#products')).toBeVisible();
  await page.getByRole('link', { name: 'العربية' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/القطعة الكهربائية/);

  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto('/en');
  await expect(plain).toHaveTitle(/\| PRIME IIS$/);
  await expect(plain.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(plain.locator('link[hreflang=ar]')).toHaveAttribute('href', /\/ar$/);
  await expect(plain.getByText('Motor maintenance', { exact: true }).first()).toBeVisible();
  expect((await plain.goto('/en/missing'))?.status()).toBe(404);
  await context.close();
});

test('the browser takes over the finished page without drawing it again', async ({ page }) => {
  const faults: string[] = [];
  page.on('pageerror', (error) => faults.push(error.message));
  page.on('console', (message) => message.type() === 'error' && faults.push(message.text()));
  for (const address of ['/ar', '/en?utm_source=mail#brands']) {
    // The script waits until the element from the server has its mark
    let release = () => {};
    const marked = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/assets\/index-.*\.js$/, async (route) => {
      await marked;
      await route.continue();
    });
    await page.goto(address, { waitUntil: 'commit' });
    await page.locator('h1').evaluate((heading) => heading.setAttribute('data-first', ''));
    release();
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1[data-first]')).toBeVisible();
  }
  await expect(page.locator('#brands')).toBeInViewport();
  await page.getByLabel('Start with a part number or model').fill('6SL3210');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel(/^Part number, model or fault/)).toHaveValue('6SL3210');
  expect(faults).toEqual([]);
});
