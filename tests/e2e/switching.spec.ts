import { expect, test, type Browser, type Page } from '@playwright/test';
import { CLIENT_HEADER } from '../../packages/shared/src/client-header';
import { API, openAdmin } from './helpers';

const HEADLINES = {
  a: 'The right electrical part for your line',
  b: 'Every part of the machine, supplied or repaired',
  c: 'Control the speed. Keep the line running.',
};
const NAMES = {
  a: 'Corporate Precision',
  b: 'Industrial Cinematic',
  c: 'Engineering Technology',
};
type Id = keyof typeof NAMES;

/** What a visitor without account and scripts gets, like a search engine. */
async function visit(browser: Browser) {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  const status = (await page.goto('/en'))?.status();
  const headline = (await page.getByRole('heading', { level: 1 }).innerText()).replace(/\s+/g, ' ');
  const head = await page
    .locator('title, meta[name=description], link[hreflang], link[rel=canonical]')
    .evaluateAll((tags) => tags.map((tag) => tag.outerHTML));
  const { site } = JSON.parse((await page.locator('#site-data').textContent()) ?? '{}');
  await context.close();
  const { company, services, categories, brands, texts } = site;
  return { status, headline, head, content: { company, services, categories, brands, texts } };
}
const card = (page: Page, id: Id) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: NAMES[id] }) });

async function confirm(page: Page, button: string) {
  await page.getByRole('alertdialog').getByRole('button', { name: button }).click();
  await expect(page.getByRole('alertdialog')).toBeHidden();
}
const headline = (browser: Browser) => expect.poll(async () => (await visit(browser)).headline);

/** The state that a test starts from, whatever ran before. */
async function activate(page: Page, template: Id) {
  const { active } = await (await page.request.get(`${API}/v1/website`)).json();
  if (active === template) return;
  const answer = await page.request.post(`${API}/v1/website/activate`, {
    headers: { [CLIENT_HEADER]: 'test' },
    data: { template, current: active },
  });
  expect(answer.status()).toBe(200);
}
test.beforeEach(async ({ page, browser }) => {
  await activate(page, 'c');
  await activate(page, 'a');
  await headline(browser).toBe(HEADLINES.a);
});

test('A, B, C and back to A, without losing anything', async ({ page, browser }) => {
  test.slow();
  const before = await visit(browser);
  expect(before).toMatchObject({ status: 200, headline: HEADLINES.a });
  expect(before.head).toHaveLength(6);
  await openAdmin(page, '/templates', 'en');

  // Looking at B changes nothing for visitors
  await card(page, 'b')
    .getByRole('button', { name: /^Preview/ })
    .click();
  const dialog = page.getByRole('dialog', { name: `Preview of ${NAMES.b}` });
  const shown = page.frameLocator('iframe').getByRole('heading', { level: 1 });
  await expect(shown).toHaveText(HEADLINES.b);
  for (const [size, width] of Object.entries({ Phone: 390, Tablet: 820, Desktop: 1440 })) {
    await dialog.getByRole('button', { name: size }).click();
    await expect
      .poll(() =>
        page
          .frameLocator('iframe')
          .locator('html')
          .evaluate(() => window.innerWidth),
      )
      .toBe(width);
  }
  await dialog.getByRole('button', { name: 'العربية' }).click();
  await expect(shown).toHaveText(/كل جزء في الماكينة/);
  expect((await visit(browser)).headline).toBe(HEADLINES.a);

  // From the preview to the website
  await dialog.getByRole('button', { name: `Activate ${NAMES.b}` }).click();
  await confirm(page, 'Activate');
  await expect(dialog).toBeHidden();
  await expect(card(page, 'b').getByText('Visitors see this')).toBeVisible();
  await headline(browser).toBe(HEADLINES.b);

  await card(page, 'c')
    .getByRole('button', { name: /^Activate/ })
    .click();
  await confirm(page, 'Activate');
  await headline(browser).toBe(HEADLINES.c);

  // It is stored on the server, not in this window
  await page.reload();
  await expect(card(page, 'c').getByText('Visitors see this')).toBeVisible();

  await card(page, 'a')
    .getByRole('button', { name: /^Activate/ })
    .click();
  await confirm(page, 'Activate');
  await headline(browser).toBe(HEADLINES.a);

  // Addresses, search data and content are the same as before
  expect(await visit(browser)).toEqual(before);
  const rows = page.getByRole('row').filter({ hasText: 'Test Owner' });
  for (const [index, id] of (['a', 'c', 'b'] as const).entries()) {
    await expect(rows.nth(index)).toContainText(NAMES[id]);
  }
});

test('goes back to the template before, and the log says so', async ({ page, browser }) => {
  await openAdmin(page, '/templates', 'en');
  for (const [id, other] of [
    ['c', 'a'],
    ['a', 'c'],
  ] as const) {
    await page.getByRole('button', { name: `Go back to ${NAMES[id]}` }).click();
    await confirm(page, `Go back to ${NAMES[id]}`);
    await headline(browser).toBe(HEADLINES[id]);
    await expect(page.getByRole('button', { name: `Go back to ${NAMES[other]}` })).toBeVisible();
  }
  await page.goto('/admin/audit');
  await expect(page.getByText('Previous template restored').first()).toBeVisible();
  await expect(page.getByText('Template: from C to A').first()).toBeVisible();
});
