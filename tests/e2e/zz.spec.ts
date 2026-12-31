import { test } from '@playwright/test';
import { PAGES } from './pages';
for (const still of [false, true]) test(`tabs still=${still}`, async ({ page }) => {
  test.setTimeout(120000);
  if (still) await page.emulateMedia({ reducedMotion: 'reduce' });
  await PAGES['homepage']?.(page, 'ar');
  for (let i = 0; i < 38; i += 1) {
    await page.keyboard.press('Tab');
    const line = await page.evaluate(async () => {
      const el = document.activeElement as HTMLElement; const out: string[] = [];
      const start = performance.now();
      for (let w = 0; w < 60; w += 1) {
        const b = el.getBoundingClientRect();
        if (w === 0 || w === 5 || w === 20 || w === 40 || w === 59 || b.top < innerHeight) out.push(`${Math.round(performance.now() - start)}ms top=${Math.round(b.top)} y=${Math.round(scrollY)}`);
        if (b.top < innerHeight) break;
        await new Promise((r) => setTimeout(r, 50));
      }
      return `${el.tagName} ${(el.getAttribute('href') ?? el.getAttribute('name') ?? el.textContent ?? '').slice(0, 24)} h=${document.documentElement.scrollHeight} ${out.join(' | ')}`;
    });
    console.log(i, line);
  }
});
