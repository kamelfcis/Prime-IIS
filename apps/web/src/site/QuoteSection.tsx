import { Button, cn, Field } from '@prime/design-system';
import { INQUIRY_NEEDS } from '@prime/shared';
import { MessageCircle } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useText, type Texts } from '../lib/i18n';
import { formatPhone, useSite, whatsappLink } from './site-data';
import { Heading, Section, Text } from './ui';

type Need = (typeof INQUIRY_NEEDS)[number];
const TEXT: Texts<{
  phone: string;
  whatsapp: string;
  email: string;
  company: string;
  name: string;
  contactPhone: string;
  contactEmail: string;
  need: string;
  needs: Record<Need, string>;
  details: string;
  send: string;
  detailsMissing: string;
  contactMissing: string;
  ready: string;
  open: string;
  edit: string;
}> = {
  ar: {
    phone: 'الهاتف',
    whatsapp: 'واتساب',
    email: 'البريد',
    company: 'الشركة',
    name: 'الاسم',
    contactPhone: 'الهاتف أو واتساب',
    contactEmail: 'البريد الإلكتروني',
    need: 'ماذا تحتاج؟',
    needs: {
      part: 'قطع غيار أو معدات',
      motor_repair: 'إصلاح محرك',
      drive_repair: 'إصلاح مغير سرعة',
      contract: 'عقد صيانة سنوي',
      support: 'دعم فني',
    },
    details: 'رقم القطعة أو الموديل أو العطل',
    send: 'إرسال الطلب',
    detailsMissing: 'اكتب رقم القطعة أو الموديل أو وصف العطل.',
    contactMissing: 'اكتب رقم هاتف أو بريدًا إلكترونيًا لنرد عليك.',
    ready: 'طلبك جاهز. أرسله على واتساب، ويمكنك إرفاق صورة لوحة البيانات في المحادثة.',
    open: 'أرسل على واتساب',
    edit: 'تعديل الطلب',
  },
  en: {
    phone: 'Phone',
    whatsapp: 'WhatsApp',
    email: 'Email',
    company: 'Company',
    name: 'Your name',
    contactPhone: 'Phone or WhatsApp',
    contactEmail: 'Email',
    need: 'What do you need?',
    needs: {
      part: 'Spare parts or equipment',
      motor_repair: 'Motor repair',
      drive_repair: 'Drive repair',
      contract: 'Annual maintenance contract',
      support: 'Technical support',
    },
    details: 'Part number, model or fault',
    send: 'Send request',
    detailsMissing: 'Enter the part number, the model or the fault.',
    contactMissing: 'Enter a phone number or an email, so we can answer.',
    ready:
      'Your request is ready. Send it on WhatsApp, where you can also attach a photo of the nameplate.',
    open: 'Send on WhatsApp',
    edit: 'Change the request',
  },
};

export const FIELD = 'min-h-12.5 rounded-sm px-3.5';
const LABELS = '[&_label]:text-[15px]';

/** Opens a ready message. Phase 09 sends requests to the dashboard instead. */
export function ReadyMessage({
  message,
  onEdit,
  className,
}: {
  message: string;
  onEdit: () => void;
  className?: string;
}) {
  const text = useText(TEXT);
  const { company } = useSite();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={box}
      tabIndex={-1}
      role="status"
      className={cn('flex flex-col items-start gap-5 border p-6 outline-none', className)}
    >
      <Text>{text.ready}</Text>
      <div className="flex flex-wrap gap-3">
        {company.whatsapp && (
          <Button asChild variant="primary" size="large">
            <a href={whatsappLink(company.whatsapp, message)} target="_blank" rel="noreferrer">
              <MessageCircle aria-hidden />
              {text.open}
            </a>
          </Button>
        )}
        <Button size="large" onClick={onEdit}>
          {text.edit}
        </Button>
      </div>
    </div>
  );
}

function QuoteForm({ partNumber }: { partNumber: string }) {
  const text = useText(TEXT);
  const { language } = useSite();
  const form = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState<{ message: string; partNumber: string } | null>(null);
  // Another part number from the first screen makes the prepared message wrong
  const message = ready?.partNumber === partNumber ? ready.message : null;
  const [errors, setErrors] = useState<{ details?: string; contact?: string }>({});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const found = {
      ...(read('details') ? {} : { details: text.detailsMissing }),
      ...(read('phone') || read('email') ? {} : { contact: text.contactMissing }),
    };
    setErrors(found);
    if (Object.keys(found).length) {
      const field = found.contact ? 'phone' : 'details';
      form.current?.querySelector<HTMLElement>(`[name=${field}]`)?.focus();
      return;
    }
    const lines = [
      ['', text.needs[read('need') as Need]],
      [text.details, read('details')],
      [text.company, read('company')],
      [text.name, read('name')],
      [text.contactPhone, read('phone')],
      [text.contactEmail, read('email')],
    ];
    const summary = lines
      .filter(([, value]) => value)
      .map(([label, value]) => (label ? `${label}: ${value}` : value))
      .join('\n');
    setReady({ message: summary, partNumber });
  }

  return (
    <>
      {message && <ReadyMessage message={message} onEdit={() => setReady(null)} />}
      <form
        ref={form}
        noValidate
        hidden={message !== null}
        onSubmit={submit}
        className={cn(
          'grid grid-cols-1 content-start gap-x-6 gap-y-5 [&[hidden]]:hidden sm:grid-cols-2',
          LABELS,
        )}
      >
        <Field label={text.company}>
          {(control) => (
            <input {...control} name="company" autoComplete="organization" className={INPUT} />
          )}
        </Field>
        <Field label={text.name}>
          {(control) => <input {...control} name="name" autoComplete="name" className={INPUT} />}
        </Field>
        <Field label={text.contactPhone} error={errors.contact}>
          {(control) => (
            <input
              {...control}
              name="phone"
              type="tel"
              dir="ltr"
              autoComplete="tel"
              className={cn(INPUT, 'rtl:text-end')}
            />
          )}
        </Field>
        <Field label={text.contactEmail}>
          {(control) => (
            <input
              {...control}
              name="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              className={cn(INPUT, 'rtl:text-end')}
            />
          )}
        </Field>
        <Field label={text.need} className="sm:col-span-2">
          {(control) => (
            <select {...control} name="need" className={INPUT}>
              {INQUIRY_NEEDS.map((need) => (
                <option key={need} value={need}>
                  {text.needs[need]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field required label={text.details} error={errors.details} className="sm:col-span-2">
          {(control) => (
            <textarea
              // A part number from the first screen arrives here
              key={`${language} ${partNumber}`}
              {...control}
              name="details"
              rows={4}
              defaultValue={partNumber}
              className={cn(INPUT, 'resize-y')}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" size="large" className="sm:col-span-2">
          {text.send}
        </Button>
      </form>
    </>
  );
}
const INPUT = cn(
  'w-full border border-input bg-navy-950 py-3 text-[16px] text-white aria-invalid:border-orange-400 focus-visible:outline-offset-0',
  FIELD,
);

function ContactRow({
  label,
  value,
  href,
}: {
  label: string;
  value: string | null;
  href?: string;
}) {
  if (!value) return null;
  return (
    <div className="flex flex-wrap justify-between gap-x-6 gap-y-1.5 border-t py-2.5 text-[17px]">
      <dt className="py-2 text-navy-300">{label}</dt>
      <dd className="ltr-value">
        {href ? (
          <a
            href={href}
            className="inline-flex min-h-(--touch) items-center underline-offset-4 hover:underline"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

/** The same in all three designs. */
export function QuoteSection({ partNumber = '' }: { partNumber?: string }) {
  const text = useText(TEXT);
  const { company, texts } = useSite();
  const email = company.salesEmail ?? company.email;
  return (
    <Section id="quote" className="on-dark bg-navy-900">
      <div className="grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-2">
        <div className="flex flex-col gap-5.5">
          <Heading size="strong">{texts['quote.title']}</Heading>
          <Text className="text-[19px] text-navy-100">{texts['quote.body']}</Text>
          <dl className="mt-4 border-b">
            <ContactRow
              label={text.phone}
              value={company.phone && formatPhone(company.phone)}
              href={`tel:${company.phone}`}
            />
            <ContactRow
              label={text.whatsapp}
              value={company.whatsapp && formatPhone(company.whatsapp)}
              href={whatsappLink(company.whatsapp ?? '')}
            />
            <ContactRow label={text.email} value={email} href={`mailto:${email}`} />
          </dl>
        </div>
        <div className="min-w-0">
          <QuoteForm partNumber={partNumber} />
        </div>
      </div>
    </Section>
  );
}
