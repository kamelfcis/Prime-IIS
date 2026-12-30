import type { EmployeeInput, Language } from '@prime/shared';
import { formatPhone, html, ltr, printLogo, toDocument, type Part } from '../../print/html';
import { drawQr } from '../../print/qr';

export type CardData = {
  employee: EmployeeInput;
  qrTarget: string;
  website: string | null;
  address: Record<Language, string | null>;
  /** Shown as written below, such as "@primeiis". */
  social: { label: string; handle: string }[];
};

const LABELS: Record<Language, Record<string, string>> = {
  en: { phone: 'Phone', email: 'Email', website: 'Website', address: 'Address' },
  ar: { phone: 'الهاتف', email: 'البريد', website: 'الموقع', address: 'العنوان' },
};

// The approved card is 90 x 55 mm. The paper has 3 mm more on every
// side, which the print shop cuts off, so coloured areas continue to the edge of the paper.
const CSS = `
@page{size:96mm 61mm;margin:0}
*{box-sizing:border-box;margin:0}
body{-webkit-print-color-adjust:exact;font-family:"IBM Plex Sans","IBM Plex Sans Arabic",sans-serif;color:#10243a}
.paper{width:96mm;height:61mm;position:relative;overflow:hidden;break-after:page;background:#fff}
.paper:last-child{break-after:auto}
.art{position:absolute;left:0;top:0;width:96mm;height:61mm}
.navy{background:#10243a}
.ghost{position:absolute;right:-20mm;top:-5mm;width:64mm}
.front-logo{position:absolute;left:8.6mm;bottom:8.6mm;width:41.6mm}
.front-logo svg{display:block;width:100%;height:auto}
.edge{position:absolute;top:0;bottom:0;width:38.73mm;background:#10243a}
.paper[dir=ltr] .edge{right:0;clip-path:polygon(38.1% 0,100% 0,100% 100%,0 100%)}
.paper[dir=rtl] .edge{left:0;clip-path:polygon(0 0,61.9% 0,100% 100%,0 100%)}
.text{position:absolute;inset-inline-start:8.6mm;top:8.2mm;bottom:8.2mm;width:56mm;display:flex;flex-direction:column;justify-content:space-between}
.name{font-weight:700;text-wrap:balance}
.paper[dir=ltr] .name{font-family:"Barlow";font-size:4.6mm;line-height:1.05;letter-spacing:-.01em}
.paper[dir=rtl] .name{font-size:4mm;line-height:1.3}
.paper[dir=rtl]{font-family:"IBM Plex Sans Arabic","IBM Plex Sans",sans-serif}
.title{font-size:2.6mm;color:#b84a06;font-weight:500;margin-top:0.6mm}
.rows{display:flex;flex-direction:column;gap:0.9mm;font-size:2.4mm;line-height:1.3}
.rows div{display:flex;gap:1.6mm}
.rows dt{width:11.8mm;flex:none;color:#4b5864}
.rows dd{font-weight:500;max-width:42mm;overflow-wrap:anywhere}
.symbol{position:absolute;inset-inline-end:8.2mm;top:7.8mm;width:8.8mm}
.symbol svg,.qr svg{display:block;width:100%;height:auto}
.qr{position:absolute;inset-inline-end:6.6mm;bottom:7mm;width:20.4mm}
@media screen{html{background:#e8edf2}body{padding:24px;display:flex;flex-direction:column;gap:24px;align-items:center}}`;

function side(language: Language, card: CardData): Part {
  const { employee, website, address, social } = card;
  const isArabic = language === 'ar';
  const label = LABELS[language];
  const rows: [string, Part][] = [
    [label.phone ?? '', employee.phone && ltr(formatPhone(employee.phone))],
    [label.email ?? '', employee.email && ltr(employee.email)],
    [label.website ?? '', website && ltr(website.replace(/^https?:\/\/|\/$/g, ''))],
    [label.address ?? '', address[language]],
    ...social.map(({ label: name, handle }): [string, Part] => [name, ltr(handle)]),
  ];
  return html`<section class="paper" lang="${language}" dir="${isArabic ? 'rtl' : 'ltr'}">
    <div class="art">
      <div class="edge"></div>
      <div class="text">
        <div>
          <p class="name">${isArabic ? employee.nameAr : employee.nameEn}</p>
          <p class="title">${isArabic ? employee.titleAr : employee.titleEn}</p>
        </div>
        <dl class="rows">
          ${rows
            .filter(([, value]) => value)
            .map(
              ([name, value]) =>
                html`<div>
                  <dt>${name}</dt>
                  <dd>${value}</dd>
                </div>`,
            )}
        </dl>
      </div>
      <div class="symbol">${printLogo('symbol_reversed')}</div>
      <div class="qr">${drawQr(card.qrTarget)}</div>
    </div>
  </section>`;
}

/** Front, English side and Arabic side, ready for the print shop. */
export function drawCard(card: CardData): string {
  const front = html`<section class="paper navy" dir="ltr">
    <div class="art">
      <div class="ghost">${printLogo('symbol_ghost')}</div>
      <div class="front-logo">${printLogo('horizontal_reversed')}</div>
    </div>
  </section>`;
  return toDocument({
    title: `PRIME IIS ${card.employee.nameEn}`,
    language: 'en',
    css: CSS,
    body: [front, side('en', card), side('ar', card)],
  });
}
