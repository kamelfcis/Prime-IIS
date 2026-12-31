import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { layoutFaults, WIDTHS } from './helpers';
import { PAGES } from './pages';

for (const [name, visit] of Object.entries(PAGES)) {
  for (const language of ['ar', 'en'] as const) {
    test(`${name}, ${language}: fits all ${WIDTHS.length} widths`, async ({ page }) => {
      await visit(page, language);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await expect.poll(() => layoutFaults(page), { message: `${width} px` }).toEqual([]);
      }
    });

    test(`${name}, ${language}: no accessibility faults`, async ({ page }) => {
      // A text that is still fading in has a colour that nobody reads
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await visit(page, language);
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect(
          violations.map(
            (v) => `${width}px, ${v.id}: ${v.nodes[0]?.html} ${v.nodes[0]?.failureSummary}`,
          ),
        ).toEqual([]);
      }
    });
  }
}
