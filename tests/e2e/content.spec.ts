import { expect, test, type Browser, type Page } from '@playwright/test';
import { CLIENT_HEADER } from '../../packages/shared/src/client-header';
import { API, makePicture, open, openAdmin, openTemplate, randomColor, TEMPLATES } from './helpers';

type Section = { id: string; isVisible: boolean; texts: object; updatedAt: string };
const read = async (page: Page, path: string) =>
  (await page.request.get(`${API}/v1${path}`)).json();
const change = (page: Page, path: string, data: object) =>
  page.request.put(`${API}/v1${path}`, { headers: { [CLIENT_HEADER]: 'test' }, data });
const state = async (page: Page) => ({
  sections: (await read(page, '/content/sections')).sections as Section[],
  company: await read(page, '/settings/company'),
});
let start: Awaited<ReturnType<typeof state>>;

// Also after a failed test, so that its second try starts from the same content
test.beforeEach(async ({ page }) => {
  start = await state(page);
});
test.afterEach(async ({ page }) => {
  const now = await state(page);
  for (const { id, isVisible, texts } of start.sections) {
    const seenAt = now.sections.find((section) => section.id === id)?.updatedAt;
    await change(page, `/content/sections/${id}`, { isVisible, texts, seenAt });
  }
  await change(page, '/settings/company', {
    ...start.company.values,
    seenAt: now.company.updatedAt,
  });
  await page.request.post(`${API}/v1/website/publish`, { headers: { [CLIENT_HEADER]: 'test' } });
});

/** What a visitor without account and scripts reads. */
async function visit(browser: Browser, address = '/en') {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  const status = (await page.goto(address))?.status();
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const sections = await page
    .locator('main section[id]')
    .evaluateAll((all) => all.map(({ id }) => id));
  await context.close();
  return { status, text, sections };
}
async function publish(page: Page) {
  await page.getByRole('button', { name: 'Publish changes' }).click();
  await expect(page.getByRole('button', { name: 'Publish changes' })).toBeHidden();
}
async function save(page: Page) {
  await page.getByRole('button', { name: 'Save', exact: true }).last().click();
  await expect(page.getByText(/^Saved\. Visitors/).first()).toBeVisible();
}

test('a new service with its picture reaches visitors in all three templates', async ({
  page,
  browser,
}) => {
  test.slow();
  const name = `Panel building ${Date.now()}`;
  const file = `panel-${Date.now()}.png`;
  await openAdmin(page, '/media', 'en');
  await page.getByRole('combobox', { name: 'Upload to' }).click();
  await page.getByRole('option', { name: 'Upload to: Services' }).click();
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles(await makePicture(page, file, randomColor()));
  await expect(page.getByRole('region', { name: 'Uploads' })).toContainText('Uploaded');

  await page.getByRole('link', { name: 'Services' }).click();
  await page.getByRole('button', { name: 'Add service' }).click();
  await page.getByLabel('Name (Arabic)').fill('بناء اللوحات');
  await page.getByLabel('Name (English)').fill(name);
  await page.getByRole('button', { name: 'Choose a picture' }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill(file);
  await page.getByRole('dialog').getByRole('listitem').getByRole('button').first().click();
  await expect(page.getByRole('group', { name: 'Picture' }).getByRole('img')).toBeVisible();
  await save(page);

  const isShown = page.getByRole('switch', { name: `Show ${name} on the website` });
  await expect(isShown).not.toBeChecked();
  await isShown.click();
  await expect(isShown).toBeChecked();
  expect((await visit(browser)).text).not.toContain(name);

  // First only in the preview, then for everyone
  await page.getByRole('button', { name: 'Look before publishing' }).click();
  const preview = page.frameLocator('iframe');
  await expect(preview.getByText(name, { exact: true }).first()).toBeAttached();
  expect((await visit(browser)).text).not.toContain(name);
  await page.getByRole('dialog').getByRole('button', { name: 'Publish changes' }).click();
  await expect.poll(async () => (await visit(browser)).text).toContain(name);
  expect((await visit(browser, '/ar')).text).toContain('بناء اللوحات');
  for (const template of TEMPLATES) {
    await openTemplate(page, template, 'en');
    await expect(page.locator('main').getByText(name, { exact: true }).first()).toBeAttached();
  }

  // And away again
  await openAdmin(page, '/services', 'en');
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(isShown).toBeHidden();
  await publish(page);
  await expect.poll(async () => (await visit(browser)).text).not.toContain(name);
});

test('texts and order change in the preview beside the form, then for visitors', async ({
  page,
  browser,
}) => {
  test.slow();
  const before = await visit(browser);
  const headline = `Parts that fit ${Date.now()}`;
  await page.setViewportSize({ width: 1920, height: 1000 });
  await openAdmin(page, '/content?tab=template&template=a', 'en');
  const shown = page.frameLocator('iframe').getByRole('heading', { level: 1 });
  const field = page.getByLabel('Headline of the first screen (English)');
  const old = await field.inputValue();
  await expect(shown).toHaveText(old);

  await field.fill(headline);
  await page.getByRole('button', { name: 'Move Brands up' }).click();
  await save(page);
  await expect(shown).toHaveText(headline);
  expect(await visit(browser)).toEqual(before);
  await publish(page);
  await expect.poll(async () => (await visit(browser)).text).toContain(headline);
  const { sections } = await visit(browser);
  expect(sections.indexOf('brands')).toBe(before.sections.indexOf('brands') - 1);

  await field.fill(old);
  await page.getByRole('button', { name: 'Move Brands down' }).click();
  await save(page);
  await publish(page);
  await expect.poll(async () => visit(browser)).toEqual(before);
});

test('a hidden section, a phone number and the privacy page', async ({ page, browser }) => {
  test.slow();
  await openAdmin(page, '/content', 'en');
  const support = page.getByRole('switch', { name: 'Show the section Technical support' });
  await support.click();
  await expect(support).not.toBeChecked();
  await page.getByRole('tab', { name: 'Privacy' }).click();
  await expect(page.getByLabel('Text (Arabic)')).toHaveCount(1);
  await page.getByLabel('Text (Arabic)').fill('## بياناتك\n\nنحفظ طلبك فقط.');
  await page.getByLabel('Text (English)').fill('## Your data\n\nWe only keep your request.');
  await save(page);
  const policy = page.getByRole('switch', { name: 'Show the privacy page' });
  await policy.click();
  await expect(policy).toBeChecked();
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Phone', { exact: true }).fill('+20 2 2345 6789');
  await save(page);
  expect((await visit(browser, '/en/privacy')).status).toBe(404);
  await publish(page);

  await expect.poll(async () => (await visit(browser, '/en/privacy')).status).toBe(200);
  const site = await visit(browser);
  expect(site.sections).not.toContain('support');
  expect(site.text).toMatch(/\+?20 ?2 ?2345 ?6789/);
  expect((await visit(browser, '/en/privacy')).text).toContain('We only keep your request.');
  expect(await (await page.request.get('/sitemap.xml')).text()).toContain('/en/privacy</loc>');
  const robots = await page.request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap: ');
  // From the footer, inside the running application
  await open(page, '/ar');
  await page.getByRole('contentinfo').getByRole('link', { name: 'سياسة الخصوصية' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'بياناتك' })).toBeVisible();
});

test('two people do not overwrite each other', async ({ page }) => {
  await openAdmin(page, '/brands', 'en');
  // The form reads its entry on its own. A later change is then one that it has not seen
  const loaded = page.waitForResponse(/\/content\/brands\/[^/?]+$/);
  await page.getByRole('button', { name: /^OMRON/ }).click();
  await loaded;
  const list = await (await page.request.get(`${API}/v1/content/brands`)).json();
  const { id, values, updatedAt } = list.items.find(
    (item: { values: { name: string } }) => item.values.name === 'OMRON',
  );
  await page.request.put(`${API}/v1/content/brands/${id}`, {
    headers: { 'X-Prime-Client': 'test' },
    data: { ...values, scopeEn: 'By a colleague', seenAt: updatedAt },
  });
  await page.getByLabel('Supply scope (English)').fill('Mine');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText(/Someone else changed this/)).toBeVisible();
  await page.getByRole('button', { name: 'Load the new version' }).click();
  await expect(page.getByLabel('Supply scope (English)')).toHaveValue('By a colleague');
  await page.getByLabel('Supply scope (English)').fill(values.scopeEn);
  await save(page);
});
