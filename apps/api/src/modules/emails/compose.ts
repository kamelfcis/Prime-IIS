import {
  companySettings,
  inquiries,
  mediaAssets,
  profileRequests,
  quotations,
  type Database,
} from '@prime/database';
import {
  formatMoney,
  PROFILE_LINK_DAYS,
  type EmailTemplate,
  type InquiryNeed,
  type Language,
} from '@prime/shared';
import { eq } from 'drizzle-orm';
import type { ObjectStore } from '../../storage';
import { formatPhone } from '../../print/html';
import type { QuotationDocument } from '../quotations/document';
import { drawLetter, writeLetter, type Letter } from './letter';

export type Email = {
  subject: string;
  html: string;
  text: string;
  attachments: { filename: string; content: Buffer }[];
};
export type EmailRequest = {
  template: EmailTemplate;
  language: Language;
  entityId: string;
  /** What a person wrote instead of the standard text. */
  message?: string | undefined;
  /** Only for the profile. A preview shows an example. */
  link?: string | undefined;
  /** A preview names the file without reading it. */
  withFiles: boolean;
};
const DEFAULT_WEBSITE = 'https://www.primeiis.com';

const NEEDS: Record<InquiryNeed, string> = {
  part: 'قطع غيار أو معدات',
  motor_repair: 'إصلاح محرك',
  drive_repair: 'إصلاح مغير سرعة',
  contract: 'عقد صيانة سنوي',
  support: 'دعم فني',
};
const formatDate = (date: string, language: Language) =>
  new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    dateStyle: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));

export const hello = (name: string | null, language: Language) =>
  language === 'ar' ? (name ? `أهلًا ${name}،` : 'أهلًا بكم،') : name ? `Dear ${name},` : 'Hello,';

/** The standard text of a quotation. The dashboard shows it, and it can be changed there. */
export function quotationMessage(document: QuotationDocument): string {
  const { quotation, reference } = document;
  return quotation.language === 'ar'
    ? `نشكركم على اهتمامكم بـ PRIME IIS.\nمرفق مع هذه الرسالة عرض السعر رقم ${reference} بصيغة PDF، وبه البنود والأسعار والشروط كاملة.\n\nيسعدنا الرد على أي استفسار أو تعديل تحتاجونه.`
    : `Thank you for your interest in PRIME IIS.\nQuotation ${reference} is attached as a PDF, with all items, prices and terms.\n\nWe are happy to answer any question or to change what you need.`;
}

export function createComposer({ db, store }: { db: Database; store: ObjectStore }) {
  async function readCompany(language: Language): Promise<{ website: string } & Letter['company']> {
    const [[company], [logo]] = await Promise.all([
      db.select().from(companySettings),
      db.select().from(mediaAssets).where(eq(mediaAssets.id, 'logo-horizontal-reversed-png')),
    ]);
    if (!company) throw new Error('The company settings are missing. Run "pnpm db seed"');
    const logoUrl = logo && !logo.deletedAt ? store.publicUrl(logo.objectKey) : null;
    return {
      name: company.name,
      fullName: company.fullNameEn,
      website: (company.website ?? DEFAULT_WEBSITE).replace(/\/$/, ''),
      // Mail programs of customers cannot reach a computer in development
      logoUrl: logoUrl?.startsWith('https://') ? logoUrl : null,
      contacts: [
        company.phone ?? company.whatsapp,
        company.salesEmail ?? company.email,
        company.website?.replace(/^https?:\/\//, ''),
        language === 'ar' ? company.addressAr : company.addressEn,
      ].flatMap((contact) =>
        contact ? [contact.startsWith('+') ? formatPhone(contact) : contact] : [],
      ),
    };
  }
  const finish = (
    subject: string,
    letter: Letter,
    attachments: Email['attachments'] = [],
  ): Email => ({
    // A line end in a subject could add lines of its own to the message
    subject: subject.replace(/\s+/g, ' ').trim().slice(0, 200),
    html: drawLetter(letter),
    text: writeLetter(letter),
    attachments,
  });

  async function quotation(request: EmailRequest): Promise<Email> {
    const [found] = await db
      .select({ row: quotations, file: mediaAssets })
      .from(quotations)
      .leftJoin(mediaAssets, eq(mediaAssets.id, quotations.pdfMediaId))
      .where(eq(quotations.id, request.entityId));
    if (!found?.row.issuedSnapshot) throw new Error('The quotation is not issued');
    const document = found.row.issuedSnapshot as unknown as QuotationDocument;
    const { quotation: offer, reference, issueDate, totals } = document;
    const { language } = offer;
    const isArabic = language === 'ar';
    const filename = `${reference}.pdf`;
    const attachments: Email['attachments'] = [];
    if (request.withFiles) {
      const content = found.file && (await store.readBytes('private', found.file.objectKey));
      if (!content) throw new Error('The PDF of the quotation is missing');
      attachments.push({ filename, content });
    }
    const title = isArabic ? `عرض سعر رقم ${reference}` : `Quotation ${reference}`;
    const fact = (label: string, value: string | null | undefined, isLtr = false) =>
      value ? [{ label, value, isLtr }] : [];
    return finish(
      isArabic
        ? `عرض سعر ${reference} من PRIME IIS لـ ${offer.customerCompany}`
        : `Quotation ${reference} from PRIME IIS for ${offer.customerCompany}`,
      {
        language,
        summary: isArabic
          ? `الإجمالي ${formatMoney(totals.totalMinor, offer.currency)}، وملف PDF مرفق.`
          : `Total ${formatMoney(totals.totalMinor, offer.currency)}, with the PDF attached.`,
        title,
        paragraphs: [
          hello(offer.customerContact ?? offer.customerCompany, language),
          ...(request.message || quotationMessage(document)).split(/\n\s*\n/),
        ],
        facts: [
          ...fact(isArabic ? 'العميل' : 'Customer', offer.customerCompany),
          ...fact(isArabic ? 'رقم العرض' : 'Quotation', reference, true),
          ...fact(isArabic ? 'التاريخ' : 'Date', issueDate && formatDate(issueDate, language)),
          ...fact(
            isArabic ? 'ساري حتى' : 'Valid until',
            offer.validUntil && formatDate(offer.validUntil, language),
          ),
          ...fact(isArabic ? 'مدة التوريد' : 'Delivery', offer.leadTime),
        ],
        highlight: {
          label: isArabic ? 'الإجمالي' : 'Total',
          value: formatMoney(totals.totalMinor, offer.currency),
        },
        company: await readCompany(language),
      },
      attachments,
    );
  }

  async function inquiry(request: EmailRequest): Promise<Email> {
    const [row] = await db.select().from(inquiries).where(eq(inquiries.id, request.entityId));
    if (!row) throw new Error('The request does not exist');
    if (request.template === 'inquiry.reply') {
      const { language } = row;
      const isArabic = language === 'ar';
      return finish(isArabic ? `بخصوص طلبك ${row.reference}` : `Your request ${row.reference}`, {
        language,
        summary: (request.message ?? '').slice(0, 120),
        title: isArabic ? `بخصوص طلبك رقم ${row.reference}` : `Your request ${row.reference}`,
        paragraphs: [
          hello(row.contactName || row.company || null, language),
          ...(request.message ?? '').split(/\n\s*\n/),
        ],
        note: isArabic ? `طلبك: ${row.message}` : `Your request: ${row.message}`,
        company: await readCompany(language),
      });
    }
    const company = await readCompany('ar');
    const who = row.company || row.contactName || 'عميل';
    return finish(`طلب جديد ${row.reference} من ${who}`, {
      language: 'ar',
      summary: row.message.slice(0, 120),
      title: `طلب جديد من ${who}`,
      paragraphs: [row.message],
      facts: [
        { label: 'الرقم', value: row.reference, isLtr: true },
        { label: 'محتاج', value: NEEDS[row.need] },
        { label: 'الاسم', value: row.contactName },
        { label: 'الهاتف', value: row.phone ?? '', isLtr: true },
        { label: 'الإيميل', value: row.email ?? '', isLtr: true },
      ].filter(({ value }) => value),
      button: { label: 'افتح الطلب', url: `${company.website}/admin/requests?id=${row.id}` },
      company,
    });
  }

  async function profile(request: EmailRequest): Promise<Email> {
    const [row] = await db
      .select()
      .from(profileRequests)
      .where(eq(profileRequests.id, request.entityId));
    if (!row) throw new Error('The request does not exist');
    if (request.template === 'profile_request.new') {
      const company = await readCompany('ar');
      return finish(`طلب بروفايل من ${row.email}`, {
        language: 'ar',
        summary: 'محتاج موافقتك قبل ما الملف يتبعت.',
        title: 'طلب جديد لملف الشركة',
        paragraphs: ['حد طلب ملف الشركة من الموقع. الملف مش هيتبعت غير بعد موافقتك.'],
        facts: [
          { label: 'الإيميل', value: row.email, isLtr: true },
          { label: 'اللغة', value: row.language === 'ar' ? 'العربية' : 'الإنجليزية' },
        ],
        button: { label: 'راجع الطلب', url: `${company.website}/admin/profile-requests` },
        company,
      });
    }
    const { language } = row;
    const isArabic = language === 'ar';
    return finish(isArabic ? 'ملف شركة PRIME IIS' : 'The PRIME IIS company profile', {
      language,
      summary: isArabic ? 'الملف الذي طلبته جاهز.' : 'The profile you asked for is ready.',
      title: isArabic ? 'ملف الشركة جاهز' : 'Our company profile is ready for you',
      paragraphs: [
        hello(row.contactName || null, language),
        isArabic
          ? 'نشكرك على اهتمامك بـ PRIME IIS. يمكنك فتح ملف الشركة وتحميله من الزر التالي.'
          : 'Thank you for your interest in PRIME IIS. You can open and download our company profile with this button.',
      ],
      button: {
        label: isArabic ? 'افتح ملف الشركة' : 'Open the company profile',
        url: request.link ?? DEFAULT_WEBSITE,
      },
      note: isArabic
        ? `الرابط خاص بك ويعمل لمدة ${PROFILE_LINK_DAYS} يومًا.`
        : `The link is for you and works for ${PROFILE_LINK_DAYS} days.`,
      company: await readCompany(language),
    });
  }

  return (request: EmailRequest): Promise<Email> => {
    if (request.template === 'quotation') return quotation(request);
    return request.template.startsWith('inquiry') ? inquiry(request) : profile(request);
  };
}
export type Composer = ReturnType<typeof createComposer>;
