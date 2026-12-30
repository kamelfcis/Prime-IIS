import { Button } from '@prime/design-system';
import { FileDown } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { openDocument } from '../site/site-data';
import { SmallPage, useAddressLanguage } from './SmallPage';

const TEXT = {
  ar: {
    title: 'ملف شركة PRIME IIS',
    body: 'الملف جاهز للتحميل بصيغة PDF.',
    open: 'حمّل الملف',
    ended: 'انتهى هذا الرابط',
    endedBody: 'الروابط تعمل لمدة محدودة. يمكنك طلب الملف مرة أخرى من الموقع.',
    failed: 'تعذّر فتح الملف. تأكد من الاتصال بالإنترنت ثم جرّب مرة أخرى.',
    again: 'اطلب الملف من الموقع',
  },
  en: {
    title: 'PRIME IIS company profile',
    body: 'The file is ready to download as a PDF.',
    open: 'Download the file',
    ended: 'This link has ended',
    endedBody: 'Links work for a limited time. You can ask for the file again on the website.',
    failed: 'The file could not be opened. Check your internet connection and try again.',
    again: 'Ask for the file on the website',
  },
};

/**
 * The page behind a link from an email. The file opens after a click only, because mail programs
 * look at every link themselves.
 */
export function DocumentPage() {
  const { token = '' } = useParams();
  const language = useAddressLanguage();
  const text = TEXT[language];
  const [state, setState] = useState<'ready' | 'busy' | 'ended' | 'loading'>('ready');
  async function open() {
    setState('busy');
    const answer = await openDocument(token);
    if ('url' in answer) window.location.assign(answer.url);
    setState('url' in answer ? 'ready' : answer.failed);
  }
  const isEnded = state === 'ended';
  return (
    <SmallPage language={language} title={text.title}>
      <div className="flex flex-col items-center gap-5 px-6 py-14 text-center">
        <h1 className="text-[26px] leading-tight font-bold">{isEnded ? text.ended : text.title}</h1>
        <p className="text-muted-foreground">{isEnded ? text.endedBody : text.body}</p>
        {isEnded ? (
          <Button asChild size="large">
            <a href={`/${language}#profile`}>{text.again}</a>
          </Button>
        ) : (
          <Button
            variant="primary"
            size="large"
            loading={state === 'busy'}
            onClick={() => void open()}
          >
            <FileDown aria-hidden />
            {text.open}
          </Button>
        )}
        {state === 'loading' && (
          <p role="alert" className="font-medium text-destructive">
            {text.failed}
          </p>
        )}
      </div>
    </SmallPage>
  );
}
