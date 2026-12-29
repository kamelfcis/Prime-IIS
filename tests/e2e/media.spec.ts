import { expect, test, type Page } from '@playwright/test';
import { openAdmin } from './helpers';

/** A real picture, drawn by the browser. The colour makes its content unique. */
async function makePicture(page: Page, name: string, color: string) {
  const data = await page.evaluate((fill) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 800;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No canvas');
    context.fillStyle = fill;
    context.fillRect(0, 0, 1200, 800);
    return canvas.toDataURL('image/png').split(',')[1] ?? '';
  }, color);
  return { name, mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}
const randomColor = () =>
  `#${Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, '0')}`;
const input = (page: Page) => page.locator('input[type=file][multiple]');

test('upload, describe, replace and delete a picture', async ({ page, request }) => {
  await openAdmin(page, '/media', 'en');
  const name = `motor-${Date.now()}.png`;
  await page.getByRole('combobox', { name: 'Upload to' }).click();
  await page.getByRole('option', { name: 'Upload to: Services' }).click();
  const good = await makePicture(page, name, randomColor());
  await input(page).setInputFiles([
    good,
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('not a picture') },
    { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<script>alert(1)</script>') },
  ]);
  const uploads = page.getByRole('region', { name: 'Uploads' });
  await expect(uploads.getByRole('listitem').filter({ hasText: name })).toContainText('Uploaded');
  await expect(uploads.getByText('Not uploaded')).toHaveCount(2);

  // The thumbnail really loads from the storage
  const search = page.getByRole('searchbox');
  await search.fill(name);
  await expect(page.getByText('Pictures: 1')).toBeVisible();
  const card = page.getByRole('button', { name: `Open ${name}` });
  await expect
    .poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(320);

  await card.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('1200 × 800');
  await dialog.getByLabel('Description in English').fill('Orange test motor');
  await dialog.getByRole('button', { name: 'Save description' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  const before = (await dialog.getByRole('img').getAttribute('src')) ?? '';

  const newName = `new-${name}`;
  await dialog
    .locator('input[type=file]')
    .setInputFiles(await makePicture(page, newName, randomColor()));
  await expect(dialog).toContainText(newName);
  await expect(dialog.getByLabel('Description in English')).toHaveValue('Orange test motor');
  const after = (await dialog.getByRole('img').getAttribute('src')) ?? '';
  expect(after).not.toBe(before);
  expect((await request.get(after)).headers()['content-type']).toBe('image/webp');

  await dialog.getByRole('button', { name: 'Delete picture' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete picture' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('No pictures match this search')).toBeVisible();
  expect((await request.get(after)).status()).toBe(404);
});

test('pictures can be dropped on the page', async ({ page }) => {
  await openAdmin(page, '/media', 'ar');
  const name = `dropped-${Date.now()}.png`;
  const { buffer } = await makePicture(page, name, randomColor());
  const transfer = await page.evaluateHandle(
    ([data, filename]) => {
      const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
      const result = new DataTransfer();
      result.items.add(new File([bytes], filename, { type: 'image/png' }));
      return result;
    },
    [buffer.toString('base64'), name] as const,
  );
  const zone = page.getByRole('group', { name: 'اختار صور' });
  await zone.dispatchEvent('dragover', { dataTransfer: transfer });
  await zone.dispatchEvent('drop', { dataTransfer: transfer });
  await expect(page.getByRole('region', { name: 'الرفع' })).toContainText('اترفعت');
  await expect(page.getByRole('button', { name: `افتح ${name}` })).toBeVisible();
});
