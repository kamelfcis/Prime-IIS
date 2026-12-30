import type { Language } from '@prime/shared';
import { html, ltr, type Part } from '../../print/html';

export type Letter = {
  language: Language;
  /** Shown by mail programs beside the subject. */
  summary: string;
  title: string;
  /** Lines of their own stay lines of their own. */
  paragraphs: string[];
  facts?: { label: string; value: string; isLtr?: boolean }[];
  /** One amount or number that matters most. */
  highlight?: { label: string; value: string };
  button?: { label: string; url: string };
  note?: string;
  company: {
    name: string;
    fullName: string;
    website: string | null;
    contacts: string[];
    /** A public address. Without it, the name stands there as text. */
    logoUrl: string | null;
  };
};

const NAVY = '#10243A';
const ORANGE = '#F97316';
const GREY = '#4B5864';
const LINE = '#DAE1E7';

/** Tables and styles in every element, because mail programs ignore much of modern HTML. */
export function drawLetter(letter: Letter): string {
  const { language, company, facts = [], highlight, button, note } = letter;
  const isArabic = language === 'ar';
  const font = `font-family:${isArabic ? "'IBM Plex Sans Arabic',Tahoma,Arial" : "'IBM Plex Sans',Arial,Helvetica"},sans-serif`;
  const start = isArabic ? 'right' : 'left';
  const end = isArabic ? 'left' : 'right';
  const text = `${font};font-size:16px;line-height:${isArabic ? 1.8 : 1.6};color:${NAVY};text-align:${start}`;
  const paragraph = (value: string): Part =>
    html`<p style="margin:0 0 16px;${text}">
      ${value.split('\n').map((line, index) => (index ? html`<br />${line}` : line))}
    </p>`;
  return `<!doctype html>${html`<html lang="${language}" dir="${isArabic ? 'rtl' : 'ltr'}">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="color-scheme" content="light only" />
      <title>${letter.title}</title>
    </head>
    <body style="margin:0;padding:0;background:#ECF0F3">
      <div style="display:none;max-height:0;overflow:hidden">${letter.summary}</div>
      <table
        role="presentation"
        width="100%"
        cellpadding="0"
        cellspacing="0"
        style="background:#ECF0F3"
      >
        <tr>
          <td align="center" style="padding:24px 12px">
            <table
              role="presentation"
              width="100%"
              cellpadding="0"
              cellspacing="0"
              style="max-width:600px;background:#FFFFFF"
            >
              <tr>
                <td style="background:${NAVY};padding:26px 32px;text-align:${start}">
                  ${
                    company.logoUrl
                      ? html`<img
                          src="${company.logoUrl}"
                          alt="${company.name}"
                          width="190"
                          style="display:inline-block;border:0;width:190px;height:auto;color:#FFFFFF;${font};font-size:22px;font-weight:bold"
                        />`
                      : html`<span style="${font};font-size:24px;font-weight:bold;color:#FFFFFF"
                          >${ltr(company.name)}</span
                        >`
                  }
                </td>
              </tr>
              <tr>
                <td style="height:4px;line-height:4px;font-size:0;background:${ORANGE}">&nbsp;</td>
              </tr>
              <tr>
                <td style="padding:32px 32px 8px">
                  <h1
                    style="margin:0 0 20px;${font};font-size:24px;line-height:1.35;color:${NAVY};text-align:${start}"
                  >
                    ${letter.title}
                  </h1>
                  ${letter.paragraphs.map(paragraph)}
                </td>
              </tr>
              ${
                facts.length > 0 &&
                html`<tr>
                  <td style="padding:0 32px 16px">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                      ${facts.map(
                        ({ label, value, isLtr }) =>
                          html`<tr>
                            <td
                              style="padding:10px 0;border-top:1px solid ${LINE};${font};font-size:15px;color:${GREY};text-align:${start};vertical-align:top;width:38%"
                            >
                              ${label}
                            </td>
                            <td
                              style="padding:10px 0;border-top:1px solid ${LINE};${font};font-size:15px;font-weight:600;color:${NAVY};text-align:${start};vertical-align:top"
                            >
                              ${isLtr ? ltr(value) : value}
                            </td>
                          </tr>`,
                      )}
                    </table>
                  </td>
                </tr>`
              }
              ${
                highlight &&
                html`<tr>
                  <td style="padding:0 32px 24px">
                    <table
                      role="presentation"
                      width="100%"
                      cellpadding="0"
                      cellspacing="0"
                      style="background:${NAVY}"
                    >
                      <tr>
                        <td
                          style="padding:16px 20px;${font};font-size:16px;color:#FFFFFF;text-align:${start}"
                        >
                          ${highlight.label}
                        </td>
                        <td
                          style="padding:16px 20px;${font};font-size:20px;font-weight:bold;white-space:nowrap;color:#FFFFFF;text-align:${end}"
                        >
                          ${ltr(highlight.value)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>`
              }
              ${
                button &&
                html`<tr>
                  <td style="padding:0 32px 24px;text-align:${start}">
                    <a
                      href="${button.url}"
                      style="display:inline-block;background:${ORANGE};color:${NAVY};${font};font-size:17px;font-weight:bold;text-decoration:none;padding:14px 26px"
                      >${button.label}</a
                    >
                  </td>
                </tr>`
              }
              ${
                note &&
                html`<tr>
                  <td
                    style="padding:0 32px 24px;${font};font-size:14px;line-height:1.6;color:${GREY};text-align:${start}"
                  >
                    ${note}
                  </td>
                </tr>`
              }
              <tr>
                <td
                  style="padding:22px 32px;border-top:1px solid ${LINE};${font};font-size:13px;line-height:1.7;color:${GREY};text-align:${start}"
                >
                  <strong style="color:${NAVY}">${ltr(company.name)}</strong
                  ><br />${ltr(company.fullName)}${company.contacts.map((contact) => html`<br />${ltr(contact)}`)}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`}`;
}

/** For mail programs that show no HTML, and for spam filters that expect both. */
export function writeLetter(letter: Letter): string {
  const { facts = [], highlight, button, note, company } = letter;
  return [
    letter.title,
    ...letter.paragraphs,
    [...facts, ...(highlight ? [highlight] : [])]
      .map(({ label, value }) => `${label}: ${value}`)
      .join('\n'),
    button && `${button.label}: ${button.url}`,
    note,
    [company.name, company.fullName, ...company.contacts].join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}
