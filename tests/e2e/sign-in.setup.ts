import { expect, test } from '@playwright/test';
import { OWNER, OWNER_STATE } from './accounts';
import { signIn } from './helpers';

test('sign in as the owner', async ({ page }) => {
  await signIn(page, OWNER);
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.context().storageState({ path: OWNER_STATE });
});
