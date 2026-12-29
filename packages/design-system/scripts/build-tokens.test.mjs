import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildTokens } from './build-tokens.mjs';

const file = (path) =>
  readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

function luminance(hex) {
  const [r, g, b] = [1, 3, 5]
    .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const css = buildTokens();
/** The variables of one block, on top of the ones it inherits. */
function scope(...selectors) {
  const values = {};
  for (const selector of selectors) {
    const start = css.indexOf(`\n${selector} {`);
    const block = css.slice(start, css.indexOf('\n}', start));
    for (const [, key, value] of block.matchAll(/--([\w-]+): ([^;]+);/g)) values[key] = value;
  }
  return values;
}

describe('design tokens', () => {
  it.each([
    ['tokens.json', '68b1860b6acb86b16c87be04f27392f40fa2dea148d6632640c2c1d39426ebb8'],
    ['dashboard-tokens.json', 'ee3c8a7bda629853e0861b475831297b07ea1622a631858306a449e69b2f2233'],
  ])('%s is the approved file, unchanged', (name, approved) => {
    expect(
      createHash('sha256')
        .update(file(`../tokens/${name}`))
        .digest('hex'),
    ).toBe(approved);
  });

  it('tokens.css is up to date', () => {
    expect(file('../src/styles/tokens.css'), 'run "pnpm tokens"').toBe(css);
  });

  const site = scope(':root');
  const dark = scope(':root', '.on-dark');
  const dashboard = scope(':root', '[data-surface="dashboard"]');
  it.each([
    ['site text', site.foreground, site.background, 4.5],
    ['site secondary text on grey', site['muted-foreground'], site.muted, 4.5],
    ['orange text', site['primary-text'], site.background, 4.5],
    ['button text', site['primary-foreground'], site.primary, 4.5],
    ['button text, hover', site['primary-foreground'], site['primary-hover'], 4.5],
    ['input border', site.input, site.background, 3],
    ['dark text', dark['muted-foreground'], dark.background, 4.5],
    ['dark orange text', dark['primary-text'], dark.background, 4.5],
    ['dashboard secondary text', dashboard['muted-foreground'], dashboard.background, 4.5],
    ['sidebar labels', site['sidebar-muted'], site.sidebar, 4.5],
    ['delete text', site.destructive, site.background, 4.5],
    ...['new', 'wait', 'ok', 'no', 'neutral'].map((name) => [
      `status ${name}`,
      site[`status-${name}`],
      site[`status-${name}-surface`],
      4.5,
    ]),
  ])('%s has enough contrast', (_name, text, surface, minimum) => {
    expect(contrast(text, surface)).toBeGreaterThanOrEqual(minimum);
  });
});
