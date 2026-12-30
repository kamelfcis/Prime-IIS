import type { DigitalCard, Language } from '@prime/shared';

/** Commas and line ends have a meaning in this format. */
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** A contact that every phone can save. */
export function toVcard(card: DigitalCard, language: Language): string {
  const name = card.name[language] || card.name.en;
  const title = card.title[language] || card.title.en;
  const address = card.company.address[language];
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escape(name)};;;;`,
    `FN:${escape(name)}`,
    `ORG:${escape(card.company.name)}`,
    title && `TITLE:${escape(title)}`,
    card.phone && `TEL;TYPE=WORK,VOICE:${card.phone}`,
    card.whatsapp && card.whatsapp !== card.phone && `TEL;TYPE=CELL:${card.whatsapp}`,
    card.email && `EMAIL;TYPE=WORK:${escape(card.email)}`,
    card.company.website && `URL:${card.company.website}`,
    address && `ADR;TYPE=WORK:;;${escape(address)};;;;`,
    'END:VCARD',
    '',
  ]
    .filter((line) => line !== null && line !== false)
    .join('\r\n');
}
