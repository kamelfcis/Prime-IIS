import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { GALLERY, open } from './helpers';

const MENUS = [
  ['dialog', 'Open dialog', 'dialog'],
  ['drawer', 'Open drawer', 'dialog'],
  ['confirmation', 'Delete service', 'alertdialog'],
  ['media picker', 'Choose picture', 'dialog'],
] as const;

for (const width of [375, 1440]) {
  for (const [name, button, role] of MENUS) {
    test(`${name} at ${width} px: fits, accessible, Escape closes it`, async ({ page }) => {
      await page.setViewportSize({ width, height: 667 });
      await open(page, `${GALLERY}/en`);
      await page.getByRole('button', { name: button }).last().click();
      const layer = page.getByRole(role);
      await expect(layer).toBeVisible();
      await expect
        .poll(async () => {
          const box = await layer.boundingBox();
          return (
            box &&
            box.x >= 0 &&
            box.y >= 0 &&
            box.x + box.width <= width &&
            box.y + box.height <= 667
          );
        })
        .toBe(true);
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(layer).toBeHidden();
    });
  }
}

test('dialogs fill a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, `${GALLERY}/ar`);
  await page.getByRole('button', { name: 'افتح نافذة' }).click();
  await expect
    .poll(() => page.getByRole('dialog').boundingBox())
    .toEqual({ x: 0, y: 0, width: 375, height: 667 });
});

test('row menu works by keyboard', async ({ page }) => {
  await open(page, `${GALLERY}/en`);
  const button = page.getByRole('button', { name: /^Actions: 7\.5/ }).locator('visible=true');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Edit' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Delete service' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test('select opens inside a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, `${GALLERY}/ar`);
  await page.getByRole('combobox').click();
  const box = await page.getByRole('listbox').boundingBox();
  expect(box?.x).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
  await page.getByRole('option', { name: 'مغيرات السرعة' }).click();
  await expect(page.getByRole('combobox')).toHaveText('مغيرات السرعة');
});

test('messages are announced', async ({ page }) => {
  await open(page, `${GALLERY}/en`);
  await page.getByRole('button', { name: 'Show a message' }).click();
  await expect(page.getByRole('region', { name: /Notifications/ })).toContainText('Changes saved');
});
