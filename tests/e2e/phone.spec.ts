import { expect, test } from '@playwright/test';
import { layoutFaults, makePicture, open, openAdmin, randomColor } from './helpers';

// The daily work on a small phone, with a finger instead of a mouse
test.use({ viewport: { width: 375, height: 667 }, hasTouch: true });

test.afterEach(async ({ page }) => {
  expect(await layoutFaults(page)).toEqual([]);
});

test('ask for an offer on the website', async ({ page }) => {
  await open(page, '/ar');
  await page.getByRole('banner').getByRole('button').first().tap();
  const menu = page.getByRole('dialog');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  const form = page.locator('#quote');
  await form.getByLabel('الهاتف أو واتساب').fill('01000000000');
  await form.locator('textarea').fill('ACS580');
  await form.locator('button[type=submit]').tap();
  await expect(form.getByText(/REQ-/)).toBeVisible();
});

test('write and issue a quotation', async ({ page }) => {
  await openAdmin(page, '/quotations', 'en');
  await page.getByRole('button', { name: 'New quotation' }).first().tap();
  await page.getByLabel(/^Company/).fill('Phone Foods');
  await page.getByRole('button', { name: 'Add item' }).tap();
  const item = page.getByRole('group', { name: /Item 1/ });
  await item.getByLabel(/^Description/).fill('Drive');
  await item.getByLabel(/^Unit price/).fill('100');
  await page.getByLabel('VAT %').fill('14');
  await page.getByRole('button', { name: 'The paper' }).tap();
  const dialog = page.getByRole('dialog');
  await expect(dialog.frameLocator('iframe').getByText('114.00 EGP')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Save', exact: true }).tap();
  await page.getByRole('button', { name: 'Issue quotation' }).tap();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Issue quotation' }).tap();
  await expect(page.getByRole('button', { name: 'Send by email' })).toBeVisible();
});

test('find an entry, filter a list and open it', async ({ page }) => {
  await openAdmin(page, '/products', 'en');
  await page.getByRole('main').getByRole('searchbox').first().fill('motor');
  await page.getByRole('main').getByRole('button', { name: /motor/i }).first().tap();
  await expect(page.getByRole('dialog').getByLabel('Name (English)')).toHaveValue(
    'Electrical motors',
  );
});

test('add a picture and describe it', async ({ page }) => {
  await openAdmin(page, '/media', 'en');
  const name = `phone-${Date.now()}.png`;
  await page
    .locator('input[type=file][multiple]')
    .setInputFiles(await makePicture(page, name, randomColor()));
  await expect(page.getByRole('region', { name: 'Uploads' })).toContainText('Uploaded');
  await page.getByRole('searchbox').fill(name);
  await page.getByRole('button', { name: `Open ${name}` }).tap();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Description in English').fill('From a phone');
  await dialog.getByRole('button', { name: 'Save description' }).tap();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
});
