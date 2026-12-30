import type { Language, ProfileContent } from '@prime/shared';
import { formatPhone, html, printLogo, raw, toDocument, type Html } from '../../print/html';
import { drawQr } from '../../print/qr';
import arabicPages from './pages/ar.json';
import englishPages from './pages/en.json';

// Made from the 32 approved pages. In the HTML, {{…}} marks what comes from outside, and comments
// mark parts that disappear when a fact is unknown or a page is hidden.
export type ProfilePage = {
  id: string;
  title: string;
  html: string;
  texts: Record<string, string>;
  /** Ids of library pictures, or COVER. */
  pictures: Record<string, string>;
};
export const PROFILE_PAGES: Record<Language, ProfilePage[]> = {
  ar: arabicPages as unknown as ProfilePage[],
  en: englishPages as unknown as ProfilePage[],
};
/** The cover picture belongs to the design, not to the library. */
export const COVER = 'cover-motor';
export const FIXED_PAGES: readonly string[] = ['01', '16'];

export const approvedContent = (language: Language): ProfileContent => ({
  order: PROFILE_PAGES[language].map(({ id }) => id),
  hidden: [],
  texts: {},
  pictures: {},
});

export type ProfileFacts = Record<
  'phone' | 'whatsapp' | 'email' | 'sales' | 'website' | 'address' | 'instagram' | 'linkedin',
  string | null
> & { links: string | null };
export type ProfileDocument = {
  language: Language;
  content: ProfileContent;
  facts: ProfileFacts;
  about: Record<'overview' | 'mission' | 'vision', string>;
  /** An address, or the picture itself for the printer, which cannot load anything. */
  pictureUrl: (id: string) => string;
  /** Draws one page only. */
  only?: string | undefined;
};

const css = (language: Language) => {
  const arabic = '"IBM Plex Sans Arabic","IBM Plex Sans",sans-serif';
  const latin = '"IBM Plex Sans","IBM Plex Sans Arabic",sans-serif';
  const body = language === 'ar' ? arabic : latin;
  return `@page{size:794px 1123px;margin:0}
:root{--body:${body};--head:${language === 'ar' ? arabic : `"Barlow",${latin}`}}
*{box-sizing:border-box}body{margin:0;-webkit-print-color-adjust:exact}
.page{break-after:page;position:relative}.page:last-child{break-after:auto}
.page>div{overflow:hidden}
span>svg{display:block;width:100%;height:auto}
@media screen{html{background:#e8edf2}.page{margin-bottom:24px}}`;
};

/** Pages in their order, without the hidden ones. Unknown ids are ignored, missing ones added. */
export function visiblePages(language: Language, content: ProfileContent): ProfilePage[] {
  const all = PROFILE_PAGES[language];
  const known = [...new Set(content.order)].flatMap(
    (id) => all.find((page) => page.id === id) ?? [],
  );
  return [...known, ...all.filter((page) => !known.includes(page))].filter(
    ({ id }) => FIXED_PAGES.includes(id) || !content.hidden.includes(id),
  );
}

export function drawProfile(document: ProfileDocument): string {
  const { language, content, facts, about, pictureUrl, only } = document;
  const pages = visiblePages(language, content);
  const numberOf = (id: string) => pages.findIndex((page) => page.id === id) + 1;
  const values: Record<string, Html | string | null> = {
    ...facts,
    phone: facts.phone && formatPhone(facts.phone),
    whatsapp: facts.whatsapp && formatPhone(facts.whatsapp),
    website: facts.website && facts.website.replace(/^https?:\/\/|\/$/g, ''),
  };

  function draw(page: ProfilePage): Html {
    const text = (key: string) =>
      content.texts[`${page.id}.${key}`]?.trim() || page.texts[key] || '';
    const fill = (kind: string, key: string): Html | string => {
      if (kind === 'text') return text(key);
      if (kind === 'about') return about[key as keyof typeof about] ?? '';
      if (kind === 'fact') return values[key] ?? '';
      if (kind === 'logo') return printLogo(key);
      if (kind === 'picture') {
        return pictureUrl(content.pictures[`${page.id}.${key}`] ?? page.pictures[key] ?? '');
      }
      if (kind === 'qr') return facts.links ? drawQr(facts.links) : '';
      return String(numberOf(key ? key.padStart(2, '0') : page.id));
    };
    // The contents follow the order of the pages
    const listed = page.html.replace(/(?:<!--page:\d+-->[\s\S]*?<!--\/page-->\s*)+/, (block) =>
      [...block.matchAll(/<!--page:(\d+)-->([\s\S]*?)<!--\/page-->/g)]
        .map(([, id = '', row = '']) => ({ number: numberOf(id.padStart(2, '0')), row }))
        .filter(({ number }) => number > 0)
        .sort((a, b) => a.number - b.number)
        .map(({ row }) => row)
        .join(''),
    );
    const known = listed.replace(
      /<!--if:(\w+)-->([\s\S]*?)<!--\/if-->/g,
      (_, fact: string, part: string) => (facts[fact as keyof ProfileFacts] ? part : ''),
    );
    return raw(
      known.replace(/\{\{(\w+)(?::([\w-]+))?\}\}/g, (_, kind: string, key: string = '') =>
        // Everything that people typed is escaped here
        html`${fill(kind, key)}`.toString(),
      ),
    );
  }
  const shown = only ? pages.filter(({ id }) => id === only) : pages;
  return toDocument({
    title: language === 'ar' ? 'ملف شركة PRIME IIS' : 'PRIME IIS company profile',
    language,
    css: css(language),
    body: shown.map((page) => html`<section class="page">${draw(page)}</section>`),
  });
}
