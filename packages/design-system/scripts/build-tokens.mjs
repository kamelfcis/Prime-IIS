// Builds src/styles/tokens.css from the approved token files. Never edit that file by hand.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const read = (name) =>
  JSON.parse(readFileSync(new URL(`../tokens/${name}`, import.meta.url), 'utf8'));

export function buildTokens() {
  const brand = read('tokens.json');
  const dash = read('dashboard-tokens.json');
  const ext = read('extensions.json');

  const resolve = (value) => {
    if (typeof value !== 'string') return value;
    const path = /^\{(.+)\}$/.exec(value)?.[1];
    if (!path) return value;
    const node = path.split('.').reduce((at, key) => at?.[key], brand);
    if (!node) throw new Error(`Unknown token ${value}`);
    return resolve(node.$value);
  };
  const v = (node) => resolve(node.$value);
  const family = (node) =>
    v(node)
      .map((name) => (name.includes(' ') || name === 'Barlow' ? `'${name}'` : name))
      .join(', ');
  const block = (name, entries) =>
    `${name} {\n${entries.map(([key, value]) => `  --${key}: ${value};`).join('\n')}\n}\n`;

  const light = brand.semantic.light;
  const dark = brand.semantic.dark;
  const { color: d, status, size } = dash;

  // Names follow shadcn/ui. docs/DESIGN_SYSTEM.md explains where the approved names went.
  const surface = (s) => [
    ['background', v(s.background)],
    ['foreground', v(s.foreground)],
    ['card', v(s['surface-raised'])],
    ['card-foreground', v(s.foreground)],
    ['popover', v(s['surface-raised'])],
    ['popover-foreground', v(s.foreground)],
    ['primary', v(s.accent)],
    ['primary-foreground', v(s['accent-foreground'])],
    ['primary-text', v(s['accent-text'])],
    ['secondary', v(s.surface)],
    ['secondary-foreground', v(s.foreground)],
    ['muted', v(s.surface)],
    ['muted-foreground', v(s['foreground-muted'])],
    ['accent', v(s.surface)],
    ['accent-foreground', v(s.foreground)],
    ['border', v(s.border)],
    ['input', v(s['border-strong'])],
    ['ring', v(s.ring)],
  ];

  const fluid = Object.entries(ext.fluid);
  const px = (n) => `${Number(n.toFixed(1))}px`;
  const clampOf = ([min, share, max], scale) =>
    `clamp(${px(min * scale)}, ${Number((share * scale).toFixed(3))}vw, ${px(max * scale)})`;
  const wideOf = ([, , max], scale) => {
    const end = max * ext.fluidWideGrowth.$value;
    const slope = (end - max) / (1920 - 1536);
    return `clamp(${px(max * scale)}, ${px((max - slope * 1536) * scale)} + ${Number((slope * 100 * scale).toFixed(3))}vw, ${px(end * scale)})`;
  };
  const sizes = (make, scale) => fluid.map(([name, t]) => [`fluid-${name}`, make(t.$value, scale)]);
  const ar = ext.arabicScale.$value;

  const root = [
    ...surface(light),
    ['primary-hover', v(d['accent-hover'])],
    ['destructive', v(d.danger)],
    ['stage', v(d.stage)],
    ['row-hover', v(d['row-hover'])],
    ['overlay', 'rgba(10, 24, 40, 0.6)'],
    ['sidebar', v(d.side)],
    ['sidebar-foreground', v(d['side-fg'])],
    ['sidebar-muted', v(d['side-muted'])],
    ['sidebar-hover', v(d['side-hover'])],
    ['sidebar-active', v(d['side-active'])],
    ...Object.entries(status).flatMap(([name, s]) => [
      [`status-${name}`, v(s.text)],
      [`status-${name}-surface`, v(s.surface)],
    ]),
    ['sidebar-width', v(size['side-w'])],
    ['sidebar-rail', v(ext.sidebarRail)],
    ['bar-height', v(size['bar-h'])],
    ['nav-row', v(size['row-nav'])],
    ['table-row', v(size['row-h'])],
    ['control', v(size['ctl-h'])],
    ['touch', v(ext.touchTarget)],
    ['container', v(brand.grid.container)],
    ['dashboard-content', v(ext.dashboardContent)],
    ['lean', v(brand.brand.lean)],
    ...Object.entries(brand.motion.duration).map(([k, t]) => [`duration-${k}`, v(t)]),
    ['easing', `cubic-bezier(${v(brand.motion.easing.standard).join(', ')})`],
    ...Object.entries(ext.layer).map(([k, t]) => [`layer-${k}`, v(t)]),
    ['font-display-stack', family(brand.font.family.display)],
    ['font-body-stack', family(brand.font.family.body)],
    ...sizes(clampOf, 1),
  ];

  const colors = Object.entries(brand.color)
    .filter(([name]) => name !== 'feedback')
    .flatMap(([name, steps]) =>
      Object.entries(steps).map(([step, t]) => [`color-${name}-${step}`, v(t)]),
    );
  const semantic = root
    .map(([key]) => key)
    .filter((key) =>
      /^(background|foreground|card|popover|primary|secondary|muted|accent|border|input|ring|destructive|stage|row-hover|overlay|sidebar(?!-(width|rail))|status)/.test(
        key,
      ),
    )
    .map((key) => [`color-${key}`, `var(--${key})`]);

  const type = Object.entries(brand.typography).flatMap(([name, t]) => [
    [`text-${name}`, t.$value.fontSize],
    [`text-${name}--line-height`, t.$value.lineHeight],
  ]);

  return [
    '/* Built by scripts/build-tokens.mjs from the files in tokens/. Do not edit. */\n',
    block(':root', root),
    block('.on-dark', surface(dark)),
    `/* The dashboard uses a darker secondary text and a grey page */\n${block(
      '[data-surface="dashboard"]',
      [
        ['background', v(d.canvas)],
        ['muted-foreground', v(d.muted)],
      ],
    )}`,
    `/* Arabic: one family for everything, headlines slightly smaller */\n${block(':lang(ar)', [
      ['font-display-stack', family(brand.font.family.arabic)],
      ['font-body-stack', family(brand.font.family.arabic)],
      ...sizes(clampOf, ar),
    ])}`,
    `@media (min-width: 1536px) {\n${[
      [':root', [['container', v(ext.containerWide)], ...sizes(wideOf, 1)]],
      [':lang(ar)', sizes(wideOf, ar)],
    ]
      .map(([name, entries]) => block(name, entries).replace(/^(?=.)/gm, '  '))
      .join('\n')}}\n`,
    block('@theme', [
      ['color-*', 'initial'],
      ['text-*', 'initial'],
      ['radius-*', 'initial'],
      ['shadow-*', 'initial'],
      ['font-*', 'initial'],
      ['breakpoint-*', 'initial'],
      ['color-transparent', 'transparent'],
      ['color-current', 'currentColor'],
      ['color-white', v(brand.color.steel['0'])],
      ...colors,
      ...type,
      ...Object.entries(brand.radius).map(([k, t]) => [`radius-${k}`, v(t)]),
      ...Object.entries(brand.shadow).map(([k, t]) => [`shadow-${k}`, v(t)]),
      ...Object.entries(brand.breakpoint).map(([k, t]) => [`breakpoint-${k}`, v(t)]),
    ]),
    block('@theme inline', [
      ...semantic,
      ['font-sans', 'var(--font-body-stack)'],
      ['font-display', 'var(--font-display-stack)'],
      ['ease-brand', 'var(--easing)'],
      ...fluid.flatMap(([name]) => [[`text-${name}`, `var(--fluid-${name})`]]),
    ]),
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  writeFileSync(new URL('../src/styles/tokens.css', import.meta.url), buildTokens());
}
