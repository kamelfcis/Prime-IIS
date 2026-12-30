import { expect, test, type Page } from '@playwright/test';
import { EMPLOYEE, open, openAdmin, openCard, openEmail, openEmployee } from './helpers';

async function download(page: Page, button: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: button }).click(),
  ]);
  const parts: Buffer[] = [];
  for await (const part of await file.createReadStream()) parts.push(part as Buffer);
  const bytes = Buffer.concat(parts).toString('latin1');
  expect(bytes).toMatch(/^%PDF-/);
  return { name: file.suggestedFilename(), pages: bytes.match(/\/Type\s*\/Page\b/g)?.length };
}
const visit = async (page: Page) => {
  const browser = page.context().browser();
  if (!browser) throw new Error('No browser');
  return (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
};

test('a business card: print file, digital card and contact', async ({ page }) => {
  await openEmployee(page, 'en');
  expect(await download(page, 'Print file as PDF')).toEqual({
    name: 'PRIME-IIS-card-sample-person.pdf',
    pages: 3,
  });
  // Someone who scans the code has no account
  const visitor = await visit(page);
  await visitor.goto(
    (await page.getByRole('link', { name: 'Open digital card' }).getAttribute('href')) ?? '',
  );
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText(EMPLOYEE.nameAr);
  await visitor.getByRole('button', { name: 'English' }).click();
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('Sample Person');
  await expect(visitor.getByRole('link', { name: /^Call/ })).toHaveAttribute(
    'href',
    'tel:+201000000000',
  );
  const [contact] = await Promise.all([
    visitor.waitForEvent('download'),
    visitor.getByRole('button', { name: 'Save contact' }).click(),
  ]);
  expect(contact.suggestedFilename()).toBe('sample-person.vcf');
  await visitor.goto('/card/nobody?lang=en');
  await expect(visitor.getByText('This card is not available')).toBeVisible();
  await visitor.context().close();
});

test('the company profile: change, approve, request, approve and download', async ({ page }) => {
  test.slow();
  await openAdmin(page, '/profile?lang=en', 'en');
  const start = page.getByRole('button', { name: /^(Start a|New) version$/ });
  await start.click();
  await page.getByRole('list').getByRole('button', { name: /^3/ }).click();
  const title = `Changed at ${Date.now()}`;
  await page.getByLabel('Text 1', { exact: true }).fill(title);
  await expect(page.frameLocator('iframe').getByText(title)).toBeVisible();
  // One page less in the file
  await page.getByRole('switch', { name: /^Show/ }).nth(4).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Approve version' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Approve version' }).click();
  await expect(page.getByText(/An approved version cannot be changed/)).toBeVisible({
    timeout: 30_000,
  });
  expect((await download(page, 'Download PDF')).pages).toBe(15);

  const email = `buyer-${Date.now()}@example.com`;
  const visitor = await visit(page);
  await open(visitor, '/en');
  await visitor.getByLabel(/^Work email/).fill(email);
  await visitor.getByRole('button', { name: 'Request profile' }).click();
  await expect(visitor.getByText('We have your request')).toBeVisible();

  await openAdmin(page, '/profile-requests', 'en');
  await page.getByRole('searchbox').fill(email);
  await page.getByRole('button', { name: `Open ${email}` }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  const link = await page.getByText(/\/document\//).innerText();

  await open(visitor, `${new URL(link).pathname}?lang=en`);
  await expect(visitor.locator('meta[name=robots]').last()).toHaveAttribute('content', 'noindex');
  expect(await download(visitor, 'Download the file')).toEqual({
    name: 'PRIME-IIS-Company-Profile-EN.pdf',
    pages: 15,
  });
  await visitor.context().close();
  await page.reload();
  await expect(page.getByText(/Downloaded 1 of 10 times/)).toBeVisible();
});

test('the email of a quotation can be seen before anything is sent', async ({ page }) => {
  await openEmail(page, 'en');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email text').fill('A text of our own');
  const email = dialog.frameLocator('iframe');
  await expect(email.getByText('A text of our own')).toBeVisible();
  await expect(email.getByText('114.00 EGP', { exact: true })).toBeVisible();
  // The test server has no key
  await expect(dialog.getByText(/not set up on the server yet/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Send email' })).toBeDisabled();
});

for (const language of ['ar', 'en'] as const) {
  test(`screens for print and emails, ${language}`, async ({ page }) => {
    for (const size of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(size);
      await openCard(page, language);
      await expect(page).toHaveScreenshot(`card-${language}-${size.width}.png`);
    }
  });
}
