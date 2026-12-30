import { Button, cn, Field } from '@prime/design-system';
import { useState, type FormEvent } from 'react';
import { useText, type Texts } from '../lib/i18n';
import { FIELD, ReadyMessage } from './QuoteSection';
import { useSite } from './site-data';
import { Heading, Section, Text } from './ui';

const TEXT: Texts<{ label: string; button: string; invalid: string; message: string }> = {
  ar: {
    label: 'بريد العمل',
    button: 'اطلب الملف',
    invalid: 'اكتب بريدًا إلكترونيًا صحيحًا.',
    message: 'أرجو إرسال ملف الشركة إلى:',
  },
  en: {
    label: 'Work email',
    button: 'Request profile',
    invalid: 'Enter a valid email address.',
    message: 'Please send the company profile to:',
  },
};

export function ProfileSection({ className }: { className?: string }) {
  const text = useText(TEXT);
  const { texts } = useSite();
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [ready, setReady] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
    setInvalid(!valid);
    setReady(valid);
  }
  return (
    <Section id="profile" space="s" className={className}>
      <div className="grid grid-cols-1 items-end gap-x-16 gap-y-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3.5">
          <Heading size="profile">{texts['profile.title']}</Heading>
          <Text className="text-steel-600 dark:text-navy-200">{texts['profile.body']}</Text>
        </div>
        {ready ? (
          <ReadyMessage
            message={`${text.message} ${email.trim()}`}
            onEdit={() => setReady(false)}
          />
        ) : (
          <form noValidate onSubmit={submit} className="[&_label]:text-[15px]">
            <Field required label={text.label} error={invalid ? text.invalid : undefined}>
              {(control) => (
                <div className="flex flex-wrap gap-3">
                  <input
                    {...control}
                    type="email"
                    dir="ltr"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={cn(
                      'min-w-0 flex-[1_1_260px] border border-input bg-background text-[16px] aria-invalid:border-destructive rtl:text-end',
                      FIELD,
                      'min-h-13',
                    )}
                  />
                  <Button type="submit" size="large" className="max-sm:flex-1">
                    {text.button}
                  </Button>
                </div>
              )}
            </Field>
          </form>
        )}
      </div>
    </Section>
  );
}
