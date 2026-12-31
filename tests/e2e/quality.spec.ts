import { expect, test, type Page, type Request } from '@playwright/test';
import { openAdmin } from './helpers';
import { PAGES } from './pages';

/** Every screen of the menu that loads something. */
const LISTS = [
  '',
  '/requests',
  '/profile-requests',
  '/quotations',
  '/content',
  '/templates',
  '/services',
  '/products',
  '/brands',
  '/media',
  '/cards',
  '/profile',
  '/users',
  '/audit',
  '/settings',
];
const RETRY = 'Try again';

/** What the browser complains about, such as a refused file or a fault while a page wakes up. */
function complaintsOf(page: Page): string[] {
  const found: string[] = [];
  page.on('pageerror', (error) => found.push(error.message));
  page.on('console', (message) => {
    // Tests ask for pages that do not exist, and for an account while nobody is signed in.
    // Previews of documents run no scripts, not even the one that Playwright tries to add
    if (
      message.type() === 'error' &&
      !/^(Failed to load resource|Blocked script execution in 'about:srcdoc')/.test(message.text())
    ) {
      found.push(message.text());
    }
  });
  return found;
}

for (const [name, visit] of Object.entries(PAGES)) {
  // The gallery is built without the rules for visitors
  if (name === 'gallery') continue;
  test(`${name}: the browser has nothing to complain about`, async ({ page }) => {
    const complaints = complaintsOf(page);
    // Some browsers refuse something without a word in their console
    await page.addInitScript(() => {
      document.addEventListener('securitypolicyviolation', ({ violatedDirective, blockedURI }) =>
        reportError(new Error(`Refused by the content policy: ${violatedDirective} ${blockedURI}`)),
      );
    });
    await visit(page, 'ar');
    await page.waitForLoadState('networkidle');
    expect(complaints).toEqual([]);
  });
}

for (const path of LISTS) {
  test(`/admin${path}: says when loading fails, and recovers`, async ({ page }) => {
    let isDown = true;
    await page.route(/\/v1\/(?!auth)/, (route) =>
      isDown && route.request().method() === 'GET'
        ? route.fulfill({ status: 500, json: {} })
        : route.fallback(),
    );
    await openAdmin(page, path, 'en');
    const main = page.getByRole('main');
    const retry = main.getByRole('button', { name: RETRY });
    await expect(retry.first()).toBeVisible();
    isDown = false;
    await retry.first().click();
    await expect(retry).toHaveCount(0);
    // Only the end of loading shows that it worked
    await expect(main.getByRole('status').filter({ hasText: 'Loading' })).toHaveCount(0);
    await expect(retry).toHaveCount(0);
    await expect(main.getByText(/could not|went wrong/i)).toHaveCount(0);
  });

  test(`/admin${path}: shows that it is loading`, async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/\/v1\/(?!auth)/, async (route) => {
      await held;
      await route.fallback();
    });
    await openAdmin(page, path, 'en');
    const waiting = page.getByRole('main').getByRole('status').filter({ hasText: 'Loading' });
    await expect(waiting.first()).toBeVisible();
    release();
    await expect(waiting).toHaveCount(0);
  });
}

for (const path of ['/requests', '/profile-requests', '/quotations', '/media', '/cards']) {
  test(`/admin${path}: says when there is nothing`, async ({ page }) => {
    await page.route(/\/v1\/(?!auth)/, async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const body = Object.entries((await response.json()) as object).map(([key, value]) => [
        key,
        Array.isArray(value) ? [] : key === 'total' ? 0 : value,
      ]);
      return route.fulfill({ response, json: Object.fromEntries(body) });
    });
    await openAdmin(page, path, 'en');
    await expect(
      page
        .getByRole('main')
        .getByText(/^(No|Nothing)\b/)
        .first(),
    ).toBeVisible();
  });
}

/**
 * Presses every button and link of a screen, one after another, each time on a fresh page. All of
 * them must do something that a person can notice. Changes are answered with an error, so nothing
 * is stored, and that must be shown too.
 */
const FINDS = 'button, a[href], [role=switch], [role=tab], [role=combobox]';
const BUTTONS: Record<string, string> = {
  overview: '',
  requests: '/requests',
  'profile requests': '/profile-requests',
  quotations: '/quotations',
  'pages and text': '/content',
  'website templates': '/templates',
  'edit a service': '/services?item=service-spare-parts',
  'add a product': '/products?tab=products&item=new',
  brands: '/brands',
  pictures: '/media',
  cards: '/cards',
  'company profile': '/profile',
  users: '/users',
  'audit log': '/audit',
  settings: '/settings',
  'social links': '/settings?tab=social',
};
for (const [name, path] of Object.entries(BUTTONS)) {
  test(`${name}: every button does something`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.route(/\/v1\/(?!auth)/, (route) =>
      route.request().method() === 'GET' || route.request().url().endsWith('/preview')
        ? route.fallback()
        : route.fulfill({ status: 500, json: {} }),
    );
    await openAdmin(page, path, 'en');
    const main = page.getByRole('main');
    const settle = async () => {
      await expect(main.getByRole('status').filter({ hasText: 'Loading' })).toHaveCount(0);
      await page.waitForLoadState('networkidle');
    };
    await settle();
    /** Rows repeat the same buttons, so one of each kind is enough. */
    const list = () =>
      main.locator(FINDS).evaluateAll((found) => {
        const kinds = new Set<string>();
        return found.flatMap((element, index) => {
          const box = element.getBoundingClientRect();
          const label = (element.getAttribute('aria-label') ?? element.textContent ?? '').trim();
          const kind = `${element.className} ${label.split(' ')[0]}`;
          const isDone =
            element.matches(
              ':disabled, [aria-disabled=true], [aria-pressed=true], [aria-selected=true], [aria-current=true], [aria-current=page]',
            ) || !!element.closest('fieldset:disabled');
          if (!box.width || isDone || kinds.has(kind)) return [];
          kinds.add(kind);
          return [{ index, label }];
        });
      });
    const dead: string[] = [];
    const silent: string[] = [];
    for (const { index, label } of await list()) {
      await page.goto(`/admin${path}`);
      await settle();
      const target = main.locator(FINDS).nth(index);
      let effect = '';
      const note = (text: string) => () => void (effect ||= text);
      const [onRequest, onDownload, onPopup] = ['request', 'download', 'window'].map(note);
      let isRefused = false;
      const onChange = (request: Request) => {
        const { pathname } = new URL(request.url());
        if (request.method() !== 'GET' && !/\/(auth\/.*|preview)$/.test(pathname)) isRefused = true;
      };
      page.on('request', onChange);
      page.once('filechooser', note('file chooser'));
      page.on('request', onRequest!);
      page.on('download', onDownload!);
      page.context().on('page', onPopup!);
      const before = page.url();
      await page.evaluate(() => {
        const state = window as unknown as { changed: boolean };
        state.changed = false;
        new MutationObserver(() => (state.changed = true)).observe(document.body, {
          subtree: true,
          childList: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['aria-checked', 'aria-pressed', 'aria-selected', 'aria-expanded'],
        });
      });
      const href = await target.getAttribute('href', { timeout: 4000 });
      // Another program opens these
      if (href && /^(mailto|tel):/.test(href)) continue;
      await target.click({ timeout: 4000 });
      await expect
        .poll(
          async () =>
            effect ||
            page.url() !== before ||
            page.evaluate(() => (window as unknown as { changed: boolean }).changed),
          { timeout: 2000 },
        )
        .toBeTruthy()
        .catch(() => dead.push(label || String(index)));
      if (isRefused) {
        await expect(page.getByText(/something went wrong|was not saved/i).first())
          .toBeVisible()
          .catch(() => silent.push(label || String(index)));
      }
      page.off('request', onChange);
      page.off('request', onRequest!);
      page.off('download', onDownload!);
      page.context().off('page', onPopup!);
      for (const other of page.context().pages().slice(1)) await other.close();
    }
    expect(dead).toEqual([]);
    expect(silent).toEqual([]);
  });
}

for (const name of ['homepage', 'sign-in', 'a quotation', 'settings', 'pictures', 'users']) {
  test(`${name}: the keyboard shows where it is`, async ({ page }) => {
    await PAGES[name]?.(page, 'ar');
    const lost: string[] = [];
    for (let count = 0; count < 45; count += 1) {
      await page.keyboard.press('Tab');
      const fault = await page.evaluate(async () => {
        const element = document.activeElement;
        // After the last element, the browser itself has the focus
        if (!element || element === document.body || element.tagName === 'IFRAME') return null;
        // The browser marks the calendar inside the field itself
        if (element.matches('input[type=date]:not(:focus-visible)')) return null;
        const { outlineStyle, outlineWidth, boxShadow } = getComputedStyle(element);
        let box = element.getBoundingClientRect();
        // Safari scrolls to the element a moment after it got the focus
        for (let wait = 0; wait < 20 && box.top >= innerHeight; wait += 1) {
          await new Promise((resolve) => setTimeout(resolve, 50));
          box = element.getBoundingClientRect();
        }
        const isMarked =
          (outlineStyle !== 'none' && outlineWidth !== '0px') || boxShadow !== 'none';
        const isSeen = box.bottom > 0 && box.top < innerHeight && box.width > 0;
        return isMarked && isSeen
          ? null
          : `${isMarked} ${box.top} ${box.width} ${element.outerHTML.slice(-200)}`;
      });
      if (fault) lost.push(fault);
    }
    expect(lost).toEqual([]);
  });
}
