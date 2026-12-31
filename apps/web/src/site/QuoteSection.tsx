import { Button, cn, Field } from '@prime/design-system';
import { INQUIRY_NEEDS } from '@prime/shared';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useText, type Texts } from '../lib/i18n';
import { formatPhone, sendForm, useSite, whatsappLink } from './site-data';
import { WhatsAppIcon } from './WhatsAppIcon';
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
  down: string;
  failed: string;
  received: (reference: string) => string;
  receivedBody: string;
  sending: string;
  phoneInvalid: string;
  emailInvalid: string;
  tooMany: string;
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
    received: (reference) => `وصلنا طلبك برقم ${reference}`,
    receivedBody: 'سنرد عليك قريبًا. يمكنك إرسال صورة لوحة البيانات على واتساب مع رقم الطلب.',
    sending: 'جارٍ الإرسال',
    phoneInvalid: 'اكتب رقم هاتف صحيحًا.',
    emailInvalid: 'اكتب بريدًا إلكترونيًا صحيحًا.',
    tooMany: 'أرسلت عدة طلبات. انتظر قليلًا ثم جرّب مرة أخرى، أو تواصل معنا على واتساب.',
    down: 'تعذّر الإرسال من الموقع الآن، وطلبك جاهز. أرسله على واتساب، ويمكنك إرفاق صورة لوحة البيانات في المحادثة.',
    failed: 'تعذّر الإرسال. راجع البيانات ثم جرّب مرة أخرى.',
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
    received: (reference) => `We have your request, number ${reference}`,
    receivedBody:
      'We will answer soon. You can send a photo of the nameplate on WhatsApp with this number.',
    sending: 'Sending',
    phoneInvalid: 'Enter a valid phone number.',
    emailInvalid: 'Enter a valid email address.',
    tooMany: 'You sent several requests. Wait a little and try again, or contact us on WhatsApp.',
    down: 'The website cannot send right now, but your request is ready. Send it on WhatsApp, where you can also attach a photo of the nameplate.',
    failed: 'It could not be sent. Check the details and try again.',
    open: 'Send on WhatsApp',
    edit: 'Change the request',
  },
};

export const FIELD = 'min-h-13 rounded-[12px] px-4';
const LABELS = '[&_label]:text-[15px]';

/** Opens a ready message. The way out when the server cannot be reached. */
export function ReadyMessage({
  intro,
  message,
  onEdit,
  className,
}: {
  intro: string;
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
      <Text>{intro}</Text>
      <div className="flex flex-wrap gap-3">
        {company.whatsapp && (
          <Button asChild variant="whatsapp" size="large" className="[&_svg]:size-6">
            <a href={whatsappLink(company.whatsapp, message)} target="_blank" rel="noreferrer">
              <WhatsAppIcon />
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

/** After something has arrived in the dashboard. */
export function ReceiptBox({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={box}
      tabIndex={-1}
      role="status"
      className="flex flex-col items-start gap-4 border p-6 outline-none"
    >
      {children}
    </div>
  );
}

function Receipt({ reference }: { reference: string }) {
  const text = useText(TEXT);
  const { company } = useSite();
  return (
    <ReceiptBox>
      <p className="text-[21px] font-semibold">{text.received(reference)}</p>
      <Text>{text.receivedBody}</Text>
      {company.whatsapp && (
        <Button asChild variant="whatsapp" size="large" className="[&_svg]:size-6">
          <a href={whatsappLink(company.whatsapp, reference)} target="_blank" rel="noreferrer">
            <WhatsAppIcon />
            {text.open}
          </a>
        </Button>
      )}
    </ReceiptBox>
  );
}

type Errors = { details?: string; contact?: string; email?: string; form?: string };
function QuoteForm({ partNumber }: { partNumber: string }) {
  const text = useText(TEXT);
  const { language, template } = useSite();
  const form = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState<{ message: string; partNumber: string } | null>(null);
  const [received, setReceived] = useState<{ reference: string; partNumber: string } | null>(null);
  const [isSending, setSending] = useState(false);
  // Another part number from the first screen starts another request
  const message = ready?.partNumber === partNumber ? ready.message : null;
  const reference = received?.partNumber === partNumber ? received.reference : null;
  const [errors, setErrors] = useState<Errors>({});

  function show(found: Errors) {
    setErrors(found);
    const name = found.contact ? 'phone' : found.email ? 'email' : found.details ? 'details' : null;
    if (name) form.current?.querySelector<HTMLElement>(`[name=${name}]`)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const found = {
      ...(read('details') ? {} : { details: text.detailsMissing }),
      ...(read('phone') || read('email') ? {} : { contact: text.contactMissing }),
    };
    show(found);
    if (Object.keys(found).length) return;

    setSending(true);
    const answer = await sendForm('/v1/inquiries', {
      need: read('need'),
      message: read('details'),
      company: read('company'),
      contactName: read('name'),
      phone: read('phone'),
      email: read('email'),
      homepage: read('homepage'),
      language,
      template,
    });
    setSending(false);
    if ('reference' in answer) {
      setReceived({ reference: answer.reference, partNumber });
      return;
    }
    if ('fields' in answer) {
      const { phone, email, message: details } = answer.fields;
      show({
        ...(phone ? { contact: text.phoneInvalid } : {}),
        ...(email ? { email: text.emailInvalid } : {}),
        ...(details === 'required' ? { details: text.detailsMissing } : {}),
        ...(phone || email || details === 'required' ? {} : { form: text.failed }),
      });
      return;
    }
    if (answer.failed === 'limit') {
      setErrors({ form: text.tooMany });
      return;
    }
    // Nobody loses a request because the server is down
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

  if (reference) return <Receipt reference={reference} />;
  return (
    <>
      {message && (
        <ReadyMessage intro={text.down} message={message} onEdit={() => setReady(null)} />
      )}
      <form
        ref={form}
        noValidate
        hidden={message !== null}
        onSubmit={(event) => void submit(event)}
        className={cn(
          'grid grid-cols-1 content-start gap-x-6 gap-y-5 [&[hidden]]:hidden sm:grid-cols-2',
          LABELS,
        )}
      >
        <Field label={text.company}>
          {(control) => (
            <input
              {...control}
              name="company"
              maxLength={160}
              autoComplete="organization"
              className={INPUT}
            />
          )}
        </Field>
        <Field label={text.name}>
          {(control) => (
            <input {...control} name="name" maxLength={120} autoComplete="name" className={INPUT} />
          )}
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
        <Field label={text.contactEmail} error={errors.email}>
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
              maxLength={3000}
              rows={4}
              defaultValue={partNumber}
              className={cn(INPUT, 'resize-y')}
            />
          )}
        </Field>
        {/* People never see it. Programs that fill in every field give themselves away */}
        <div aria-hidden className="hidden">
          <input name="homepage" tabIndex={-1} autoComplete="off" />
        </div>
        {errors.form && (
          <p role="alert" className="font-medium text-orange-400 sm:col-span-2">
            {errors.form}
          </p>
        )}
        <Button
          type="submit"
          variant="action"
          size="large"
          loading={isSending}
          className="sm:col-span-2"
        >
          {isSending ? text.sending : text.send}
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
