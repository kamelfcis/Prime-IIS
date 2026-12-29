import { expect, test } from '@playwright/test';
import { OWNER } from './accounts';
import { open, openAdmin, openLogin, signIn } from './helpers';

const API = 'http://localhost:4000';

test.describe('visitors', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('see the sign-in page instead of the dashboard, then the page they wanted', async ({
    page,
  }) => {
    await open(page, '/admin/quotations');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.getByLabel('الإيميل').fill(OWNER.email);
    await page.getByLabel('كلمة المرور', { exact: true }).fill(OWNER.password);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admin\/quotations$/);
  });

  test('get no data from the API', async ({ request }) => {
    for (const path of ['/v1/auth/me', '/v1/users', '/v1/audit']) {
      expect((await request.get(`${API}${path}`)).status(), path).toBe(401);
    }
  });

  test('are told when the password is wrong', async ({ page }) => {
    await openLogin(page, 'en');
    await page.getByLabel('Email').fill('nobody@example.com');
    await page.getByLabel('Password', { exact: true }).fill('wrong');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText('The email or password is wrong.');
    await expect(page).toHaveURL(/login$/);
  });
});

test('the session cookie is out of reach for scripts', async ({ page, context }) => {
  await openAdmin(page, '', 'en');
  const cookie = (await context.cookies(API)).find(({ name }) => name === 'prime_session');
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
  const readable = await page.evaluate(() => document.cookie + JSON.stringify(localStorage));
  expect(readable).not.toContain(cookie?.value ?? '?');
});

test('a new user: added, first sign-in, own rights, disabled', async ({ page, browser }) => {
  // Unique, so a second try after a failure works too
  const email = `mona-${Date.now()}@example.com`;
  await openAdmin(page, '/users', 'en');
  await page.getByRole('button', { name: 'Add user' }).click();
  await page.getByLabel('Name').fill('Mona Samir');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Create account' }).click();
  const password = (await page.locator('code').textContent()) ?? '';
  expect(password).toMatch(/^\w{4}(-\w{4}){3}$/);
  await page.getByRole('button', { name: 'Done' }).click();

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const mona = await context.newPage();
  await signIn(mona, { email, password });
  await expect(mona.getByRole('heading', { level: 1 })).toHaveText('اختار كلمة مرور جديدة');
  await mona.getByLabel('كلمة المرور المؤقتة').fill(password);
  await mona.getByLabel('كلمة المرور الجديدة').fill('copper lantern field');
  await mona.getByRole('button', { name: 'غيّر كلمة المرور' }).click();
  await expect(mona.getByRole('navigation').getByRole('link')).toHaveCount(3);

  // Language goes to the account and survives a new browser
  await mona.getByRole('button', { name: 'English' }).click();
  await expect(mona.getByRole('heading', { level: 1 })).toHaveText('Overview');
  await mona.reload();
  await expect(mona.getByRole('heading', { level: 1 })).toHaveText('Overview');
  await open(mona, '/admin/users');
  await expect(mona.getByText('Your role does not include this screen')).toBeVisible();

  const row = page.getByRole('row').filter({ hasText: email });
  await row.getByRole('button').click();
  await page.getByRole('button', { name: 'Disable account' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Disable account' }).click();
  await expect(row).toContainText('Disabled');
  await mona.reload();
  await expect(mona).toHaveURL(/login$/);
  await context.close();

  await page.getByRole('link', { name: 'Audit log' }).click();
  const entry = page.getByRole('row').filter({ hasText: email }).first();
  await expect(entry).toContainText('Status: from Active to Disabled');
});

test('signing out ends the session on the server', async ({ browser }) => {
  // Its own session, because the other tests share one
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signIn(page, OWNER);
  await expect(page.getByRole('navigation')).toBeVisible();
  const cookies = await context.cookies(API);
  await page.getByRole('button', { name: /حسابي/ }).click();
  await page.getByRole('menuitem', { name: 'خروج' }).click();
  await expect(page).toHaveURL(/login$/);
  await context.addCookies(cookies);
  expect((await context.request.get(`${API}/v1/auth/me`)).status()).toBe(401);
  await context.close();
});
