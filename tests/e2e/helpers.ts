import { expect, type Locator, type Page } from '@playwright/test';

export const GALLERY = 'http://localhost:5174/gallery';
export const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920, 2560, 3840];

export async function open(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Opens a dashboard page in the given language and sidebar state. */
export async function openAdmin(
  page: Page,
  path: string,
  language: 'ar' | 'en',
  sidebar: 'expanded' | 'collapsed' = 'expanded',
): Promise<void> {
  await page.addInitScript(
    ([lang, state]) => {
      // Only the first time, so the page's own changes survive a reload
      if (localStorage.getItem('prime-admin-language')) return;
      localStorage.setItem('prime-admin-language', lang);
      localStorage.setItem('prime-admin-sidebar', state);
    },
    [language, sidebar] as const,
  );
  await open(page, `/admin${path}`);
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
      const inScroller = el.closest('[role="region"], [role="tablist"]');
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
