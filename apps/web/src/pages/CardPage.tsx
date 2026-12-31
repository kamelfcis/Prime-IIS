import { Button, cn } from '@prime/design-system';
import type { DigitalCard, Language } from '@prime/shared';
import { Globe, Mail, MapPin, Phone, UserPlus } from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { useParams } from 'react-router';
import { formatPhone, loadCard, whatsappLink } from '../site/site-data';
import { WhatsAppIcon } from '../site/WhatsAppIcon';
import { toVcard } from '../site/vcard';
import { SmallPage, useAddressLanguage } from './SmallPage';

const TEXT = {
  ar: {
    save: 'احفظ جهة الاتصال',
    call: 'اتصال',
    whatsapp: 'واتساب',
    email: 'البريد',
    website: 'الموقع',
    address: 'العنوان',
    missing: 'هذا الكارت غير متاح',
    missingBody: 'ربما تغيّرت بيانات الموظف. يمكنك التواصل معنا من موقع الشركة.',
    failed: 'تعذّر تحميل الكارت',
    failedBody: 'تأكد من الاتصال بالإنترنت ثم جرّب مرة أخرى.',
    retry: 'أعد المحاولة',
    home: 'موقع PRIME IIS',
  },
  en: {
    save: 'Save contact',
    call: 'Call',
    whatsapp: 'WhatsApp',
    email: 'Email',
    website: 'Website',
    address: 'Address',
    missing: 'This card is not available',
    missingBody: 'The details may have changed. You can reach us through the company website.',
    failed: 'The card could not be loaded',
    failedBody: 'Check your internet connection and try again.',
    retry: 'Try again',
    home: 'PRIME IIS website',
  },
};

function Row({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  href?: string | undefined;
}) {
  const content = (
    <>
      <Icon aria-hidden className="size-5 shrink-0 text-primary-text" />
      <span className="min-w-0">
        <span className="block text-small text-muted-foreground">{label}</span>
        <bdi className="block font-medium wrap-anywhere">{value}</bdi>
      </span>
    </>
  );
  const style = 'flex min-h-16 items-center gap-4 border-t px-6 py-3';
  return (
    <li>
      {href ? (
        <a href={href} className={cn(style, 'hover:bg-row-hover -outline-offset-2')}>
          {content}
        </a>
      ) : (
        <div className={style}>{content}</div>
      )}
    </li>
  );
}

function Card({ card, language, slug }: { card: DigitalCard; language: Language; slug: string }) {
  const text = TEXT[language];
  const name = card.name[language] || card.name.en;
  const title = card.title[language] || card.title.en;
  const address = card.company.address[language];
  function save() {
    const url = URL.createObjectURL(
      new Blob([toVcard(card, language)], { type: 'text/vcard;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug}.vcf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  return (
    <>
      <div className="flex flex-col items-center gap-4 px-6 pt-8 pb-7 text-center">
        {card.photo && (
          <img
            src={card.photo}
            alt={name}
            className="size-32 rounded-full border-4 border-card bg-muted object-cover shadow-md"
          />
        )}
        <div>
          <h1 className="text-[30px] leading-tight font-bold wrap-anywhere">{name}</h1>
          {title && <p className="mt-1 text-[18px] font-medium text-primary-text">{title}</p>}
        </div>
        <Button variant="action" size="large" onClick={save}>
          <UserPlus aria-hidden />
          {text.save}
        </Button>
      </div>
      <ul>
        {card.phone && (
          <Row
            icon={Phone}
            label={text.call}
            value={formatPhone(card.phone)}
            href={`tel:${card.phone}`}
          />
        )}
        {card.whatsapp && (
          <Row
            icon={WhatsAppIcon}
            label={text.whatsapp}
            value={formatPhone(card.whatsapp)}
            href={whatsappLink(card.whatsapp)}
          />
        )}
        {card.email && (
          <Row icon={Mail} label={text.email} value={card.email} href={`mailto:${card.email}`} />
        )}
        {card.company.website && (
          <Row
            icon={Globe}
            label={text.website}
            value={card.company.website.replace(/^https?:\/\/|\/$/g, '')}
            href={card.company.website}
          />
        )}
        {address && <Row icon={MapPin} label={text.address} value={address} />}
      </ul>
      {card.social.length > 0 && (
        <p className="flex flex-wrap justify-center gap-x-6 border-t px-6 py-3">
          {card.social.map(({ label, url }) => (
            <a
              key={url}
              href={url}
              rel="noreferrer"
              className="inline-flex min-h-(--touch) items-center font-semibold underline-offset-4 hover:underline"
            >
              {label}
            </a>
          ))}
        </p>
      )}
    </>
  );
}

function Problem({ isMissing, onRetry }: { isMissing: boolean; onRetry: () => void }) {
  const language = useAddressLanguage();
  const text = TEXT[language];
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-14 text-center">
      <h1 className="text-[24px] font-bold">{isMissing ? text.missing : text.failed}</h1>
      <p className="text-muted-foreground">{isMissing ? text.missingBody : text.failedBody}</p>
      {isMissing ? (
        <Button asChild>
          <a href={`/${language}`}>{text.home}</a>
        </Button>
      ) : (
        <Button onClick={onRetry}>{text.retry}</Button>
      )}
    </div>
  );
}

/** What someone sees after scanning a business card. It stands alone, so it opens fast. */
export function CardPage() {
  const { slug = '' } = useParams();
  const language = useAddressLanguage();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ card?: DigitalCard; failed?: 'missing' | 'loading' }>({});

  useEffect(() => {
    let isCurrent = true;
    void loadCard(slug).then((answer) => isCurrent && setResult(answer));
    return () => {
      isCurrent = false;
    };
  }, [slug, attempt]);

  const { card, failed } = result;
  return (
    <SmallPage
      language={language}
      title={card ? `${card.name[language] || card.name.en} | PRIME IIS` : 'PRIME IIS'}
    >
      {card && <Card card={card} language={language} slug={slug} />}
      {failed && (
        <Problem
          isMissing={failed === 'missing'}
          onRetry={() => {
            setResult({});
            setAttempt((count) => count + 1);
          }}
        />
      )}
    </SmallPage>
  );
}
