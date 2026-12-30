import { Button, cn, Field } from '@prime/design-system';
import { useRef, useState, type FormEvent } from 'react';
import { useText, type Texts } from '../lib/i18n';
import { FIELD, ReadyMessage, ReceiptBox } from './QuoteSection';
import { sendForm, useSite } from './site-data';
import { Heading, Section, Text } from './ui';

const ar = {
  label: 'بريد العمل',
  button: 'اطلب الملف',
  sending: 'جارٍ الإرسال',
  invalid: 'اكتب بريدًا إلكترونيًا صحيحًا.',
  tooMany: 'أرسلت عدة طلبات. انتظر قليلًا ثم جرّب مرة أخرى.',
  received: 'وصلنا طلبك',
  receivedBody: 'سنراجعه ثم نرسل ملف الشركة إلى:',
  down: 'تعذّر الإرسال من الموقع الآن، وطلبك جاهز. أرسله على واتساب.',
  message: 'أرجو إرسال ملف الشركة إلى:',
};
const TEXT: Texts<typeof ar> = {
  ar,
  en: {
    label: 'Work email',
    button: 'Request profile',
    sending: 'Sending',
    invalid: 'Enter a valid email address.',
    tooMany: 'You sent several requests. Wait a little and try again.',
    received: 'We have your request',
    receivedBody: 'We will review it and send the company profile to:',
    down: 'The website cannot send right now, but your request is ready. Send it on WhatsApp.',
    message: 'Please send the company profile to:',
  },
};

export function ProfileSection({ className }: { className?: string }) {
  const text = useText(TEXT);
  const { texts, language } = useSite();
  const trap = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string>();
  const [state, setState] = useState<'open' | 'sending' | 'received' | 'down'>('open');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (state === 'sending') return;
    setError(undefined);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError(text.invalid);
      return;
    }
    setState('sending');
    const answer = await sendForm('/v1/profile-requests', {
      email: email.trim(),
      language,
      homepage: trap.current?.value ?? '',
    });
    if ('reference' in answer) {
      setState('received');
    } else if ('fields' in answer || answer.failed === 'limit') {
      setError('fields' in answer ? text.invalid : text.tooMany);
      setState('open');
    } else {
      setState('down');
    }
  }
  return (
    <Section id="profile" space="s" className={className}>
      <div className="grid grid-cols-1 items-end gap-x-16 gap-y-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3.5">
          <Heading size="profile">{texts['profile.title']}</Heading>
          <Text className="text-steel-600 dark:text-navy-200">{texts['profile.body']}</Text>
        </div>
        {state === 'received' ? (
          <ReceiptBox>
            <p className="text-[21px] font-semibold">{text.received}</p>
            <Text>
              {text.receivedBody} <bdi className="font-semibold wrap-anywhere">{email.trim()}</bdi>
            </Text>
          </ReceiptBox>
        ) : state === 'down' ? (
          <ReadyMessage
            intro={text.down}
            message={`${text.message} ${email.trim()}`}
            onEdit={() => setState('open')}
          />
        ) : (
          <form
            noValidate
            onSubmit={(event) => void submit(event)}
            className="[&_label]:text-[15px]"
          >
            <Field required label={text.label} error={error}>
              {(control) => (
                <div className="flex flex-wrap gap-3">
                  <input
                    {...control}
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    maxLength={254}
                    readOnly={state === 'sending'}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={cn(
                      'min-w-0 flex-[1_1_260px] border border-input bg-background text-[16px] aria-invalid:border-destructive rtl:text-end',
                      FIELD,
                      'min-h-13',
                    )}
                  />
                  <Button
                    type="submit"
                    size="large"
                    loading={state === 'sending'}
                    className="max-sm:flex-1"
                  >
                    {state === 'sending' ? text.sending : text.button}
                  </Button>
                </div>
              )}
            </Field>
            {/* People never see it. Programs that fill in every field give themselves away */}
            <div aria-hidden className="hidden">
              <input ref={trap} name="homepage" tabIndex={-1} autoComplete="off" />
            </div>
          </form>
        )}
      </div>
    </Section>
  );
}
