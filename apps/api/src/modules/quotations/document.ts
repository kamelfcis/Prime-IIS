import {
  formatMoney,
  toDecimal,
  type Language,
  type QuotationInput,
  type Totals,
} from '@prime/shared';
import { html, ltr, printLogo, toDocument, type Part } from '../../print/html';

/** Everything on the paper. An issued quotation stores exactly this and is drawn from it again. */
export type QuotationDocument = {
  reference: string;
  issueDate: string | null;
  quotation: QuotationInput;
  totals: Totals;
  company: {
    name: string;
    phone: string | null;
    email: string | null;
    website: string | null;
    address: string | null;
  };
};

const TEXT: Record<Language, Record<string, string>> = {
  en: {
    title: 'Quotation',
    draft: 'DRAFT, not an offer',
    customer: 'Customer',
    contact: 'Attention',
    phone: 'Phone',
    email: 'Email',
    address: 'Address',
    date: 'Date',
    valid: 'Valid until',
    lead: 'Delivery',
    number: 'No.',
    description: 'Description',
    part: 'Part number',
    quantity: 'Qty',
    price: 'Unit price',
    line: 'Total',
    subtotal: 'Subtotal',
    discount: 'Discount',
    tax: 'VAT',
    total: 'Total',
    payment: 'Payment terms',
    conditions: 'Commercial conditions',
    ours: 'For PRIME IIS',
    theirs: 'Customer approval',
    page: 'Page',
  },
  ar: {
    title: 'عرض سعر',
    draft: 'مسودة، ليست عرضًا',
    customer: 'العميل',
    contact: 'عناية',
    phone: 'الهاتف',
    email: 'البريد',
    address: 'العنوان',
    date: 'التاريخ',
    valid: 'ساري حتى',
    lead: 'مدة التوريد',
    number: 'م',
    description: 'الوصف',
    part: 'رقم القطعة',
    quantity: 'الكمية',
    price: 'سعر الوحدة',
    line: 'الإجمالي',
    subtotal: 'المجموع',
    discount: 'خصم',
    tax: 'ضريبة القيمة المضافة',
    total: 'الإجمالي',
    payment: 'شروط الدفع',
    conditions: 'الشروط التجارية',
    ours: 'عن PRIME IIS',
    theirs: 'موافقة العميل',
    page: 'صفحة',
  },
};

/** The approved corporate design. Colours are the brand's navy, orange and grey. */
const css = (language: Language, reference: string) => {
  const body =
    language === 'ar'
      ? '"IBM Plex Sans Arabic","IBM Plex Sans"'
      : '"IBM Plex Sans","IBM Plex Sans Arabic"';
  const heading = language === 'ar' ? body : `"Barlow",${body}`;
  const side = language === 'ar' ? ['right', 'left'] : ['left', 'right'];
  const small = `font:10.5px ${body};color:#4b5864`;
  return `
@page{size:A4;margin:12.7mm 13.7mm 16mm;@bottom-${side[0]}{content:"${reference}";${small}}@bottom-${side[1]}{content:counter(page) " / " counter(pages);${small}}}
*{box-sizing:border-box;margin:0}
body{font:14px/1.55 ${body},sans-serif;color:#10243a;background:#fff;-webkit-print-color-adjust:exact}
.sheet{display:flex;flex-direction:column;gap:24px}
.top{display:flex;justify-content:space-between;align-items:flex-start}
.top svg{width:236px;height:auto;display:block}
.top div{text-align:end;font-size:13px;color:#4b5864;max-width:300px}
.head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #f97316;padding-bottom:14px}
h1{font:700 38px/1.1 ${heading}}
[dir=rtl] h1{line-height:1.35}
.head div{font-size:17px;font-weight:600;text-align:end}
.draft{color:#b42318;font-size:14px}
.facts{display:grid;grid-template-columns:1fr 1fr;gap:0 40px}
.facts div div{display:grid;grid-template-columns:104px 1fr;gap:12px;padding:5px 0}
.facts dt{color:#4b5864}.facts dd{font-weight:500;overflow-wrap:anywhere}
table{width:100%;border-collapse:collapse;font-size:13.5px}
thead{display:table-header-group}
tr{break-inside:avoid}
th{background:#10243a;color:#fff;padding:10px;font-weight:600;font-size:13px;text-align:start}
td{padding:10px;border-bottom:1px solid #dae1e7;vertical-align:top;overflow-wrap:anywhere}
.end{text-align:end;white-space:nowrap}
.strong{font-weight:600}
.sums{margin-inline-start:auto;width:310px;break-inside:avoid}
.sums div{display:flex;justify-content:space-between;gap:12px;padding:6px 14px}
.sums .all{padding:12px 14px;background:#10243a;color:#fff;font-size:17px;font-weight:600;margin-top:6px}
.terms{display:grid;grid-template-columns:1fr 1fr;gap:40px}
.terms h2{font:600 14px/1.55 ${body};margin-bottom:4px;break-after:avoid}
.terms p{color:#4b5864;white-space:pre-line;overflow-wrap:anywhere}
.signs{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:64px;break-inside:avoid}
.signs div{border-top:1px solid #10243a;padding-top:8px}
@media screen{html{background:#e8edf2}body{width:794px;min-height:1123px;margin:0 auto;padding:48px 52px}}`;
};

/** 2026-12-30 as "30 Dec 2026" or in Arabic words, with the same digits in both. */
function formatDate(date: string, language: Language): string {
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: language === 'ar' ? 'long' : 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}
const formatPhone = (phone: string) =>
  phone.startsWith('+20') && phone.length === 13
    ? `+20 ${phone.slice(3, 6)} ${phone.slice(6, 9)} ${phone.slice(9)}`
    : phone;

export function drawQuotation({
  reference,
  issueDate,
  quotation,
  totals,
  company,
}: QuotationDocument): string {
  const { language, items, currency } = quotation;
  const text = (name: string) => TEXT[language][name] ?? name;
  const money = (minor: number) => ltr(formatMoney(minor));
  const fact = (name: string, value: Part) =>
    value
      ? html`<div>
          <dt>${text(name)}</dt>
          <dd>${value}</dd>
        </div>`
      : null;
  const sum = (label: Part, minor: number, sign = '') =>
    html`<div><span>${label}</span>${ltr(`${sign}${formatMoney(minor)}`)}</div>`;
  const rate = (name: string, bp: number) => html`${text(name)} ${ltr(`${toDecimal(bp, 2)}%`)}`;

  const body = html`<main class="sheet">
    <div class="top">
      ${printLogo()}
      <div>
        ${company.phone && html`<p>${ltr(formatPhone(company.phone))}</p>`}
        ${company.email && html`<p>${ltr(company.email)}</p>`}
        ${company.website && html`<p>${ltr(company.website.replace(/^https?:\/\/|\/$/g, ''))}</p>`}
        ${company.address && html`<p>${company.address}</p>`}
      </div>
    </div>
    <div class="head">
      <h1>${text('title')}</h1>
      <div>${ltr(reference)}${!issueDate && html`<p class="draft">${text('draft')}</p>`}</div>
    </div>
    <dl class="facts">
      <div>
        ${fact('customer', quotation.customerCompany)} ${fact('contact', quotation.customerContact)}
        ${fact('phone', quotation.customerPhone && ltr(formatPhone(quotation.customerPhone)))}
        ${fact('email', quotation.customerEmail && ltr(quotation.customerEmail))}
        ${fact('address', quotation.customerAddress)}
      </div>
      <div>
        ${fact('date', issueDate && formatDate(issueDate, language))}
        ${fact('valid', quotation.validUntil && formatDate(quotation.validUntil, language))}
        ${fact('lead', quotation.leadTime)}
      </div>
    </dl>
    <table>
      <thead>
        <tr>
          <th style="width:40px">${text('number')}</th>
          <th>${text('description')}</th>
          <th style="width:130px">${text('part')}</th>
          <th class="end" style="width:64px">${text('quantity')}</th>
          <th class="end" style="width:112px">${text('price')}</th>
          <th class="end" style="width:120px">${text('line')}</th>
        </tr>
      </thead>
      <tbody>
        ${items.map(
          (item, index) =>
            html`<tr>
              <td>${index + 1}</td>
              <td style="font-weight:500">${item.description}</td>
              <td>${item.partNumber && ltr(item.partNumber)}</td>
              <td class="end">${ltr(toDecimal(item.quantity, 3))}</td>
              <td class="end">${money(item.unitPrice)}</td>
              <td class="end strong">${money(totals.lines[index] ?? 0)}</td>
            </tr>`,
        )}
      </tbody>
    </table>
    <div class="sums">
      ${sum(text('subtotal'), totals.subtotalMinor)}
      ${quotation.discount > 0 && sum(rate('discount', quotation.discount), totals.discountMinor, '-')}
      ${quotation.tax > 0 && sum(rate('tax', quotation.tax), totals.taxMinor)}
      <div class="all">
        <span>${text('total')}</span>${ltr(formatMoney(totals.totalMinor, currency))}
      </div>
    </div>
    ${
      (quotation.paymentTerms || quotation.conditions) &&
      html`<div class="terms">
        ${
          quotation.paymentTerms &&
          html`<div>
            <h2>${text('payment')}</h2>
            <p>${quotation.paymentTerms}</p>
          </div>`
        }
        ${
          quotation.conditions &&
          html`<div>
            <h2>${text('conditions')}</h2>
            <p>${quotation.conditions}</p>
          </div>`
        }
      </div>`
    }
    <div class="signs">
      <div>${text('ours')}</div>
      <div>${text('theirs')}</div>
    </div>
  </main>`;
  return toDocument({
    title: `${text('title')} ${reference}`,
    language,
    css: css(language, reference),
    body,
  });
}
