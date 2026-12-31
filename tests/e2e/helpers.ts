import { CLIENT_HEADER } from '../../packages/shared/src/client-header';
import { expect, type APIResponse, type Locator, type Page } from '@playwright/test';

export const API = 'http://localhost:4000';
export const GALLERY = 'http://localhost:5174/gallery';
export const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560, 3840];

export async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

export const TEMPLATES = ['a', 'b', 'c'] as const;

/** The homepage in one template, through a preview link. Normally it stands still, with every picture loaded. */
export async function openTemplate(
  page: Page,
  template: (typeof TEMPLATES)[number],
  language: 'ar' | 'en',
  { still = true } = {},
): Promise<void> {
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' });
  const response = await page.request.post(`${API}/v1/website/preview-links`, {
    headers: { [CLIENT_HEADER]: 'test' },
    data: { template },
  });
  const { token } = (await response.json()) as { token: string };
  await open(page, `/${language}?preview=${token}`);
  if (!still) return;
  await page.evaluate(async () => {
    const pictures = [...document.images].filter((img) => img.src);
    for (const img of pictures) img.loading = 'eager';
    await Promise.all(pictures.map((img) => img.decode()));
  });
}

/** Signs in through the page, like a person. The page is in Arabic until someone changes it. */
export async function signIn(
  page: Page,
  { email, password }: { email: string; password: string },
): Promise<void> {
  await open(page, '/admin/login');
  await page.getByLabel('الإيميل').fill(email);
  await page.getByLabel('كلمة المرور', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
  await expect(page).not.toHaveURL(/login/);
}

/** The sign-in page, as a visitor without a session. */
export async function openLogin(page: Page, language: 'ar' | 'en'): Promise<void> {
  await page.context().clearCookies();
  await page.addInitScript(
    (value) => localStorage.setItem('prime-admin-language', value),
    language,
  );
  await open(page, '/admin/login');
  await expect(page.getByRole('button', { name: /^(دخول|Sign in)$/ })).toBeVisible();
}

/**
 * Opens a dashboard page in the given language and sidebar state. All tests share one owner,
 * so these two choices stay inside the test instead of going to the account.
 */
export async function openAdmin(
  page: Page,
  path: string,
  language: 'ar' | 'en',
  sidebar: 'expanded' | 'collapsed' = 'expanded',
): Promise<void> {
  let choices = { language, sidebar };
  let account: { response: APIResponse; json: object } | undefined;
  await page.route('**/v1/auth/me', async (route) => {
    const request = route.request();
    if (request.method() === 'PATCH') {
      choices = { ...choices, ...request.postDataJSON() };
    } else {
      const response = await route.fetch();
      account = { response, json: await response.json() };
    }
    if (!account) return route.continue();
    return route.fulfill({
      response: account.response,
      json: { ...account.json, ...choices },
    });
  });
  await open(page, `/admin${path}`);
}

/** A dashboard page with a form or a list, after its content has arrived. */
export async function openEditor(page: Page, path: string, language: 'ar' | 'en'): Promise<void> {
  await openAdmin(page, path, language);
  const main = page.getByRole('main');
  await expect(main.locator('input, textarea').first()).toBeVisible();
  if (path.includes('item=')) await expect(main.locator('form input').first()).toBeVisible();
  else await expect(main.getByRole('switch').or(main.locator('form')).first()).toBeVisible();
}

/** A quotation with two items, opened for editing. */
type Method = 'get' | 'post' | 'put';
async function callApi(page: Page, method: Method, path: string, data?: object) {
  const response = await page.request[method](`${API}/v1${path}`, {
    headers: { [CLIENT_HEADER]: 'test' },
    ...(data ? { data } : {}),
  });
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
  return response.json();
}

/** The number is fake. No real person belongs into a public test. */
export const EMPLOYEE = {
  nameAr: 'موظف تجريبي باسم طويل نسبيًا',
  nameEn: 'Sample Person',
  titleAr: 'مهندس مبيعات أنظمة التحكم',
  titleEn: 'Automation Sales Engineer',
  phone: '+201000000000',
  whatsapp: '+201000000000',
  email: 'sample.person@example.com',
  mediaId: null,
  isPublic: true,
};
/** One sample employee for every test. */
async function getEmployee(page: Page): Promise<{ id: string; slug: string }> {
  const { employees } = await callApi(page, 'get', '/employees');
  const known = employees.find(
    ({ values }: { values: { email: string } }) => values.email === EMPLOYEE.email,
  );
  return known ?? callApi(page, 'post', '/employees', EMPLOYEE);
}
export async function openEmployee(page: Page, language: 'ar' | 'en'): Promise<void> {
  const { id } = await getEmployee(page);
  await openAdmin(page, `/cards?id=${id}`, language);
  await expect(page.locator('iframe')).toBeVisible();
}
export async function openCard(page: Page, language: 'ar' | 'en'): Promise<void> {
  const { slug } = await getEmployee(page);
  await open(page, `/card/${slug}?lang=${language}`);
}

/** A draft of the company profile, on a page with a picture and many texts. */
export async function openProfile(
  page: Page,
  language: 'ar' | 'en',
  { isNew = false } = {},
): Promise<void> {
  const { versions } = await callApi(page, 'get', '/profiles');
  const known = versions.find(
    (version: { language: string; status: string }) =>
      version.language === language && version.status === 'draft',
  );
  const { id } = (!isNew && known) || (await callApi(page, 'post', '/profiles', { language }));
  if (isNew) {
    // A new version starts from the last one, which another test may just have changed
    const { content, updatedAt } = await callApi(page, 'get', `/profiles/${id}`);
    await callApi(page, 'put', `/profiles/${id}`, {
      content: { order: [...content.order].sort(), hidden: [], texts: {}, pictures: {} },
      seenAt: updatedAt,
    });
  }
  await openAdmin(page, `/profile?id=${id}`, language);
  await page.getByRole('list').getByRole('button', { name: /^3/ }).click();
  await expect(page.getByRole('switch').first()).toBeVisible();
}
export async function openProfileRequest(page: Page, language: 'ar' | 'en'): Promise<void> {
  const email = `long.address.of.a.buyer.${language}@example.com`;
  const find = async () => (await callApi(page, 'get', `/profile-requests?q=${email}`)).requests[0];
  if (!(await find())) await callApi(page, 'post', '/profile-requests', { email, language });
  await openAdmin(page, `/profile-requests?id=${(await find()).id}`, language);
  await expect(page.getByRole('button', { name: /^(وافق|Approve)$/ })).toBeVisible();
}

/** The email to a customer with a quotation. Nothing is ever sent from the tests. */
export async function openEmail(page: Page, language: 'ar' | 'en'): Promise<void> {
  const draft = await callApi(page, 'post', '/quotations', {});
  const saved = await callApi(page, 'put', `/quotations/${draft.id}`, {
    ...draft.values,
    language,
    customerCompany: 'Nile Foods',
    seenAt: draft.updatedAt,
    items: [{ description: 'Drive', partNumber: '', quantity: '1', unitPrice: '100' }],
  });
  await callApi(page, 'post', `/quotations/${draft.id}/issue`, { seenAt: saved.updatedAt });
  await openAdmin(page, `/quotations?id=${draft.id}`, language);
  await page.getByRole('button', { name: /^(ابعت بالإيميل|Send by email)$/ }).click();
  await expect(page.getByRole('dialog').locator('iframe')).toBeVisible();
}

export async function openQuotation(page: Page, language: 'ar' | 'en'): Promise<void> {
  const send = async (method: 'post' | 'put', path: string, data: object) =>
    (
      await page.request[method](`${API}/v1/quotations${path}`, {
        headers: { [CLIENT_HEADER]: 'test' },
        data,
      })
    ).json();
  const { id, values, updatedAt } = await send('post', '', {});
  await send('put', `/${id}`, {
    ...values,
    customerCompany: 'شركة النيل للصناعات الغذائية',
    seenAt: updatedAt,
    items: [
      {
        description: 'مغير سرعة بقدرة 7.5 كيلووات',
        partNumber: 'ACS580-01-018A-4',
        quantity: '2',
        unitPrice: '48500',
      },
      { description: 'Motor rewinding', partNumber: '', quantity: '1', unitPrice: '12750.5' },
    ],
  });
  await openAdmin(page, `/quotations?id=${id}`, language);
  await expect(page.getByRole('group', { name: /2/ }).first()).toBeVisible();
}

/** Lists what is wrong with the layout: sideways scrolling, cut text, overlaps, small targets. */
export function layoutFaults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const faults: string[] = [];
    const root = document.documentElement;
    const name = (el: Element) =>
      `<${el.tagName.toLowerCase()}> "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}"`;
    const visible = (el: Element) => {
      const box = el.getBoundingClientRect();
      // 1 px boxes are texts for screen readers
      return box.width > 1 && box.height > 1 && getComputedStyle(el).visibility !== 'hidden';
    };
    if (root.scrollWidth > root.clientWidth) {
      faults.push(`page scrolls sideways by ${root.scrollWidth - root.clientWidth} px`);
    }

    const controls = [...document.querySelectorAll('a, button, input, select, textarea')].filter(
      (el) => visible(el) && !el.closest('[aria-hidden="true"]'),
    );
    for (const el of controls) {
      const box = el.getBoundingClientRect();
      const inScroller = el.closest('[role="region"], [role="tablist"], .swipe-row');
      if (!inScroller && (box.left < -0.5 || box.right > root.clientWidth + 0.5)) {
        faults.push(`${name(el)} is outside the window`);
      }
      if (box.height < 43.5) faults.push(`${name(el)} is only ${Math.round(box.height)} px high`);
    }
    controls.forEach((a, i) => {
      for (const b of controls.slice(i + 1)) {
        if (a.contains(b) || b.contains(a)) continue;
        // Sticky bars pass over the page on purpose
        const bar = (el: Element) => el.closest('aside, header');
        if (bar(a) !== bar(b)) continue;
        const x = a.getBoundingClientRect();
        const y = b.getBoundingClientRect();
        const wide = Math.min(x.right, y.right) - Math.max(x.left, y.left);
        const high = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
        if (wide > 1 && high > 1) faults.push(`${name(a)} overlaps ${name(b)}`);
      }
    });

    for (const el of document.querySelectorAll('h1, h2, h3, p, a, button, span, th, td, dd, dt')) {
      if (!visible(el) || el.closest('.sr-only')) continue;
      const { overflowX, textOverflow } = getComputedStyle(el);
      if (
        overflowX === 'hidden' &&
        textOverflow !== 'ellipsis' &&
        el.scrollWidth > el.clientWidth + 1
      ) {
        faults.push(`${name(el)} is cut off`);
      }
    }
    for (const img of document.images) {
      if (!visible(img) || !img.naturalWidth || getComputedStyle(img).objectFit !== 'fill')
        continue;
      const drawn = img.clientWidth / img.clientHeight;
      const real = img.naturalWidth / img.naturalHeight;
      if (Math.abs(drawn / real - 1) > 0.03) faults.push(`picture ${img.alt} is stretched`);
    }
    return faults;
  });
}

/** The space between an element and one side of the window. Waits until a slide-in has finished. */
export async function expectAtEdge(
  page: Page,
  layer: Locator,
  side: 'left' | 'right',
): Promise<void> {
  await expect
    .poll(async () => {
      const box = await layer.boundingBox();
      if (!box) return null;
      const gap = side === 'left' ? box.x : (page.viewportSize()?.width ?? 0) - box.x - box.width;
      return Math.round(gap);
    })
    .toBe(0);
}

const CORS = {
  'Access-Control-Allow-Origin': 'http://localhost:5173',
  'Access-Control-Allow-Credentials': 'true',
};
const drawing = (background: string, shape: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400"><rect width="600" height="400" fill="${background}"/><circle cx="300" cy="200" r="120" fill="${shape}"/></svg>`,
  )}`;

/** The picture library with invented pictures, because the real list changes during the tests. */
export async function openPictures(
  page: Page,
  language: 'ar' | 'en',
  details = false,
): Promise<void> {
  const item = (id: string, filename: string, url: string, isLogo = false) => ({
    id,
    filename,
    url,
    thumbnailUrl: url,
    sources: isLogo ? [] : [{ width: 480, url }],
    folder: isLogo ? 'branding' : 'services',
    mimeType: 'image/webp',
    sizeBytes: 148_000,
    width: isLogo ? null : 1600,
    height: isLogo ? null : 1000,
    altAr: 'محرك كهربائي',
    altEn: 'Electric motor',
    createdAt: '2026-12-30T00:00:00.000Z',
  });
  const items = [
    item('1', 'motor.jpg', drawing('#0a1828', '#f97316')),
    item('2', 'لوحة التحكم الرئيسية في المصنع بعد التركيب.png', drawing('#ecf0f3', '#1d354f')),
    item('3', 'logo.svg', drawing('none', '#ffffff'), true),
  ];
  await page.route(/\/v1\/media\?/, (route) =>
    route.fulfill({ headers: CORS, json: { items, total: 60, page: 1, pageSize: 24 } }),
  );
  const uses = [
    {
      table: 'services',
      id: 's1',
      nameAr: 'توريد قطع الغيار والمعدات',
      nameEn: 'Spare parts and equipment supply',
    },
  ];
  await page.route('**/v1/media/1', (route) =>
    route.fulfill({ headers: CORS, json: { ...items[0], uses } }),
  );
  await openAdmin(page, '/media', language);
  await expect(page.getByRole('button', { name: /motor\.jpg/ })).toBeVisible();
  if (!details) return;
  await page.getByRole('button', { name: /motor\.jpg/ }).click();
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
}

/** The first screen with invented numbers, because the real ones change during the tests. */
export async function openOverview(page: Page, language: 'ar' | 'en'): Promise<void> {
  const entry = (id: string, action: string, actorName: string | null, summary: string) => ({
    id,
    action,
    actorName,
    summary,
    createdAt: '2026-12-30T10:00:00.000Z',
  });
  await page.route('**/v1/overview', (route) =>
    route.fulfill({
      headers: CORS,
      json: {
        requests: { new: 3, total: 12 },
        profileRequests: { pending: 1 },
        quotations: { total: 9, open: 2, accepted: 5 },
        services: { published: 9, total: 9 },
        categories: { published: 4, total: 5 },
        pictures: { total: 64, bytes: 1_900_000 },
        website: { active: 'a', hasChanges: false },
        activity: [
          entry('1', 'content.updated', 'منى سمير', 'Motor maintenance'),
          entry('2', 'content.updated', 'Test Owner', 'home-quote'),
          entry('3', 'website.published', null, '#4'),
        ],
      },
    }),
  );
  await openAdmin(page, '', language);
  await expect(page.getByRole('link', { name: /64/ })).toBeVisible();
}

/** The preview window of template B in the dashboard. */
export async function openPreview(page: Page, language: 'ar' | 'en'): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openAdmin(page, '/templates', language);
  await page
    .getByRole('button', { name: /^(معاينة|Preview of) / })
    .nth(1)
    .click();
  await expect(page.frameLocator('iframe').getByRole('heading', { level: 1 })).toBeVisible();
}

/** A real picture, drawn by the browser. The colour makes its content unique. */
export async function makePicture(page: Page, name: string, color: string) {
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
export const randomColor = () =>
  `#${Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, '0')}`;
