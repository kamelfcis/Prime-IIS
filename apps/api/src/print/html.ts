import { readPrintFile } from './files';

/** Text that was marked as safe HTML. Everything else is escaped. */
export class Html {
  constructor(readonly text: string) {}
  toString() {
    return this.text;
  }
}
export type Part = Html | string | number | null | false | undefined | readonly Part[];

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
function render(part: Part): string {
  if (part === null || part === undefined || part === false) return '';
  if (part instanceof Html) return part.text;
  if (Array.isArray(part)) return part.map(render).join('');
  return String(part).replace(/[&<>"']/g, (letter) => ENTITIES[letter] ?? letter);
}
/** Writes HTML. Every value is escaped unless it comes from this function itself. */
export const html = (strings: TemplateStringsArray, ...parts: Part[]): Html =>
  new Html(strings.reduce((all, text, index) => all + render(parts[index - 1]) + text));

/** Text with a direction of its own, such as a phone number inside Arabic. */
export const ltr = (value: Part) => html`<bdi dir="ltr">${value}</bdi>`;

const FACES = [
  ['IBM Plex Sans', 'ibm-plex-sans-latin', [400, 500, 600]],
  ['IBM Plex Sans Arabic', 'ibm-plex-sans-arabic-arabic', [400, 500, 600, 700]],
  ['Barlow', 'barlow-latin', [600, 700]],
] as const;
let fonts: string | undefined;
/** The fonts travel inside the document, so it looks the same on every server. */
function fontFaces(): string {
  fonts ??= FACES.flatMap(([family, file, weights]) =>
    weights.map((weight) => {
      const name = `${file}-${weight}-normal.woff2`;
      const data = readPrintFile(name, `packages/design-system/src/styles/fonts/${name}`);
      return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${data.toString('base64')}) format("woff2")}`;
    }),
  ).join('');
  return fonts;
}

/** Only for HTML that we made ourselves. */
export const raw = (text: string) => new Html(text);

const logos = new Map<string, Html>();
export function printLogo(name = 'horizontal_color'): Html {
  const known = logos.get(name);
  if (known) return known;
  const file = `PRIME-IIS_${name}.svg`;
  const logo = raw(
    readPrintFile(file, `apps/web/src/assets/${file}`)
      .toString('utf8')
      .replace(/^[\s\S]*?(?=<svg)/, ''),
  );
  logos.set(name, logo);
  return logo;
}

export const formatPhone = (phone: string) =>
  phone.startsWith('+20') && phone.length === 13
    ? `+20 ${phone.slice(3, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}`
    : phone;

export function toDocument({
  title,
  language,
  css,
  body,
}: {
  title: string;
  language: 'ar' | 'en';
  css: string;
  body: Part;
}): string {
  const direction = language === 'ar' ? 'rtl' : 'ltr';
  return `<!doctype html>${html`<html lang="${language}" dir="${direction}">
    <head>
      <meta charset="utf-8" />
      <title>${title}</title>
      <style>
        ${new Html(fontFaces() + css)}
      </style>
    </head>
    <body>
      ${body}
    </body>
  </html>`}`;
}
