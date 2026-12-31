import { expect, test } from '@playwright/test';
import { API, open, openAdmin } from './helpers';

test('from a request on the website to a quotation as PDF', async ({ page, browser }) => {
  test.slow();
  const company = `Nile Foods ${Date.now()}`;
  const visitor = await (
    await browser.newContext({ storageState: { cookies: [], origins: [] } })
  ).newPage();
  await open(visitor, '/en');
  const form = visitor.locator('#quote');
  await form.getByLabel('Company').fill(company);
  await form.getByLabel('Phone or WhatsApp').fill('0100 000 0000');
  await form.getByLabel(/^Part number, model or fault/).fill('ACS580, 7.5 kW');
  await form.getByRole('button', { name: 'Send request' }).click();
  await expect(form.getByText(/We have your request, number REQ-/)).toBeVisible();
  // The visitor cannot read any request, not even the own one
  expect((await visitor.request.get(`${API}/v1/inquiries`)).status()).toBe(401);
  await visitor.context().close();

  await openAdmin(page, '/requests', 'en');
  await page.getByRole('searchbox').fill(company);
  await expect(page.getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: /^Open REQ-/ }).click();
  await expect(page.locator('p').getByText('ACS580, 7.5 kW')).toBeVisible();
  await page.getByLabel('Add note').fill('Asked for the nameplate');
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByRole('listitem').getByText('Asked for the nameplate')).toBeVisible();

  await page.getByRole('button', { name: 'Make a quotation' }).click();
  await expect(page.getByLabel(/^Company/)).toHaveValue(company);
  await page.getByRole('button', { name: 'Add item' }).click();
  const item = page.getByRole('group', { name: /Item 1/ });
  await item.getByLabel(/^Description/).fill('Variable frequency drive');
  await item.getByLabel(/^Quantity/).fill('2');
  await item.getByLabel(/^Unit price/).fill('1,500.25');
  await page.getByLabel('Discount %').fill('10');
  await page.getByLabel('VAT %').fill('14');
  // 3,000.50, less 300.05, plus 378.06
  const paper = page.frameLocator('iframe');
  await expect(paper.getByText('3,078.51 EGP')).toBeVisible();
  await expect(paper.getByText('DRAFT, not an offer')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Issue quotation' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Issue quotation' }).click();
  await expect(paper.getByText('DRAFT, not an offer')).toBeHidden();

  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^PIIS-\d{4}-\d{3,}\.pdf$/);
  const parts: Buffer[] = [];
  for await (const part of await file.createReadStream()) parts.push(part as Buffer);
  expect(Buffer.concat(parts).toString('latin1')).toMatch(/^%PDF-/);

  await openAdmin(page, '/requests', 'en');
  await page.getByRole('searchbox').fill(company);
  await expect(page.getByRole('row').filter({ hasText: company })).toContainText('Quoted');
});

test('nobody loses a request while the server is down', async ({ page }) => {
  await open(page, '/en');
  await page.route('**/v1/inquiries', (route) => route.abort());
  const form = page.locator('#quote');
  await form.getByLabel('Phone or WhatsApp').fill('0100 000 0000');
  await form.getByLabel(/^Part number, model or fault/).fill('ACS580');
  await form.getByRole('button', { name: 'Send request' }).click();
  await expect(form.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute(
    'href',
    /ACS580/,
  );
});
