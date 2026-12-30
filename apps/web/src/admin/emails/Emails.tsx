import {
  Badge,
  Button,
  Dialog,
  Field,
  Input,
  LoadingRows,
  Textarea,
  toast,
} from '@prime/design-system';
import {
  emailPreviewSchema,
  emailsSchema,
  type EmailEntry,
  type EmailTemplate,
} from '@prime/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Paperclip, RotateCw, Send } from 'lucide-react';
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { z } from 'zod';
import { api, noAnswer, send } from '../../lib/api';
import { useText, type Texts } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { ERROR_TEXT, formErrors } from '../errors';
import { useFormatTime } from '../format';
import { useSettled } from '../media/use-media';
import { Panel } from '../sales/parts';
import { Screen } from '../website/PreviewDialog';

type Status = EmailEntry['status'];
const TONES: Record<Status, 'neutral' | 'new' | 'wait' | 'ok' | 'no'> = {
  queued: 'wait',
  sending: 'wait',
  sent: 'ok',
  delivered: 'ok',
  bounced: 'no',
  failed: 'no',
};

const ar = {
  title: 'الإيميلات',
  to: 'إلى',
  message: 'نص الإيميل',
  messageHint: 'سيب سطر فاضي بين كل فقرة والتانية.',
  preview: 'شكل الإيميل عند العميل',
  attached: 'مرفق:',
  send: 'ابعت الإيميل',
  queued: 'الإيميل بيتبعت. الحالة هتظهر في الصفحة.',
  notReady: 'إرسال الإيميلات لسه مش متوصل على السيرفر. تقدر تشوف شكل الإيميل بس.',
  retry: 'جرّب تاني',
  statuses: {
    queued: 'في الانتظار',
    sending: 'بيتبعت',
    sent: 'اتبعت',
    delivered: 'وصل',
    bounced: 'رجع',
    failed: 'ما اتبعتش',
  } as Record<Status, string>,
  templates: {
    'inquiry.new': 'تنبيه للفريق',
    'inquiry.reply': 'رد على العميل',
    quotation: 'عرض السعر',
    'profile_request.new': 'تنبيه للفريق',
    profile: 'رابط البروفايل',
  } as Record<EmailTemplate, string>,
  errors: {
    unreachable: 'خدمة الإيميل ما ردّتش.',
    link_replaced: 'اتعمل رابط جديد بعد الإيميل ده، فالإيميل مش هيتبعت.',
    recipient_not_allowed: 'السيرفر ده للتجربة، ومش بيبعت غير للعناوين المسموح بيها.',
    provider_401: 'مفتاح خدمة الإيميل غير صحيح.',
    provider_403: 'الدومين لسه مش متأكد عند خدمة الإيميل.',
    provider_422: 'خدمة الإيميل رفضت البيانات. راجع عنوان العميل.',
    provider_429: 'اتبعت إيميلات كتير في وقت قصير.',
  } as Record<string, string>,
  otherError: 'حصل خطأ وقت الإرسال.',
  triesAgain: 'هيتجرّب تاني لوحده.',
};
const TEXT: Texts<typeof ar> = {
  ar,
  en: {
    title: 'Emails',
    to: 'To',
    message: 'Email text',
    messageHint: 'Leave an empty line between paragraphs.',
    preview: 'What the customer sees',
    attached: 'Attached:',
    send: 'Send email',
    queued: 'The email is on its way. The page shows its status.',
    notReady: 'Sending emails is not set up on the server yet. You can only see the email.',
    retry: 'Try again',
    statuses: {
      queued: 'Waiting',
      sending: 'Sending',
      sent: 'Sent',
      delivered: 'Delivered',
      bounced: 'Bounced',
      failed: 'Not sent',
    },
    templates: {
      'inquiry.new': 'Note to the team',
      'inquiry.reply': 'Answer to the customer',
      quotation: 'Quotation',
      'profile_request.new': 'Note to the team',
      profile: 'Link to the profile',
    },
    errors: {
      unreachable: 'The email service did not answer.',
      link_replaced: 'A newer link was made after this email, so it is not sent.',
      recipient_not_allowed: 'This is a test server. It only writes to allowed addresses.',
      provider_401: 'The key of the email service is wrong.',
      provider_403: 'The email service has not verified the domain yet.',
      provider_422: 'The email service refused the details. Check the address.',
      provider_429: 'Too many emails in a short time.',
    },
    otherError: 'Something went wrong while sending.',
    triesAgain: 'It is tried again by itself.',
  },
};

type Owner = { type: 'quotations' | 'inquiries' | 'profile_requests'; id: string };
const isMoving = ({ status }: EmailEntry) => status === 'queued' || status === 'sending';

export function useEmails({ type, id }: Owner) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['emails', type, id],
    queryFn: async ({ signal }) => {
      const answer = await api(`/v1/emails?type=${type}&id=${id}`, emailsSchema, { signal });
      const before = client.getQueryData<z.infer<typeof emailsSchema>>(['emails', type, id]);
      // An email that has left can change the status of its quotation
      const wasDone = new Set(before?.emails.filter((email) => !isMoving(email)).map((e) => e.id));
      if (before && answer.emails.some((email) => !isMoving(email) && !wasDone.has(email.id))) {
        setTimeout(() => void refreshAll(client), 300);
      }
      return answer;
    },
    refetchInterval: ({ state }) => (state.data?.emails.some(isMoving) ? 3000 : false),
  });
}

/** Every email of one entry, with its status. Shows nothing while there is none. */
export function EmailLog(owner: Owner) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const client = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const emails = useEmails(owner).data?.emails ?? [];
  if (!emails.length) return null;
  async function retry(id: string) {
    setBusy(id);
    try {
      await send('POST', `/v1/emails/${id}/retry`, noAnswer);
    } catch (error) {
      toast.error(formErrors(error, errorText).form ?? errorText.failed);
    } finally {
      setBusy(null);
      void refreshAll(client);
    }
  }
  return (
    <Panel title={text.title}>
      <ul className="flex flex-col">
        {emails.map((email) => (
          <li
            key={email.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t py-3 first:border-t-0 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <p className="font-medium">
                {text.templates[email.template as EmailTemplate] ?? email.subject}
              </p>
              <p className="text-small wrap-anywhere text-muted-foreground">
                <bdi>{email.recipient}</bdi> · <bdi>{formatTime(email.createdAt)}</bdi>
              </p>
              {email.error && (
                <p className="text-small">
                  {text.errors[email.error] ?? text.otherError}
                  {email.status === 'queued' && ` ${text.triesAgain}`}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Badge status={TONES[email.status]}>{text.statuses[email.status]}</Badge>
              {email.status === 'failed' && (
                <Button
                  loading={busy === email.id}
                  disabled={busy !== null}
                  onClick={() => void retry(email.id)}
                >
                  <RotateCw aria-hidden />
                  {text.retry}
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Compose({
  owner,
  path,
  to: firstTo,
  hasFixedAddress,
  onSent,
}: {
  owner: Owner;
  path: string;
  to: string;
  hasFixedAddress: boolean;
  onSent: () => void;
}) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  const formId = useId();
  // Pressing again sends the same key, so nothing is sent twice. Another text gets another key
  const attempt = useRef({ key: '', content: '' });
  const [to, setTo] = useState(firstTo);
  /** Null until someone types. Then the server writes its standard text. */
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [isBusy, setBusy] = useState(false);
  const settled = useSettled(typed ?? '');
  const isReady = useEmails(owner).data?.isReady ?? true;
  const preview = useQuery({
    queryKey: ['email-preview', path, settled],
    queryFn: () => send('POST', `${path}/preview`, emailPreviewSchema, { message: settled }),
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 60_000,
  });
  const standard = preview.data?.message;
  const message = typed ?? standard ?? '';
  const found = formErrors(error, errorText);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isBusy) return;
    setBusy(true);
    setError(null);
    try {
      const body = { message: typed ?? '', ...(hasFixedAddress ? {} : { to }) };
      const content = JSON.stringify(body);
      if (attempt.current.content !== content) {
        attempt.current = { key: crypto.randomUUID(), content };
      }
      await send('POST', path, z.unknown(), { ...body, key: attempt.current.key });
      toast(text.queued);
      onSent();
    } catch (problem) {
      setError(problem);
    } finally {
      setBusy(false);
      void refreshAll(client);
    }
  }
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_3fr]">
      <form
        id={formId}
        noValidate
        onSubmit={(event) => void submit(event)}
        className="flex flex-col gap-5"
      >
        {!isReady && <p className="rounded-md bg-muted p-4 font-medium">{text.notReady}</p>}
        <Field label={text.to} required={!hasFixedAddress} error={found.fields.to}>
          {(control) => (
            <Input
              {...control}
              type="email"
              readOnly={hasFixedAddress}
              disabled={isBusy}
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
          )}
        </Field>
        <Field
          label={text.message}
          hint={text.messageHint}
          required={standard === undefined}
          error={found.fields.message}
        >
          {(control) => (
            <Textarea
              {...control}
              dir="auto"
              rows={9}
              maxLength={3000}
              disabled={isBusy}
              value={message}
              onChange={(event) => setTyped(event.target.value)}
            />
          )}
        </Field>
        {found.form && (
          <p role="alert" className="text-small font-medium text-destructive">
            {found.form}
          </p>
        )}
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          loading={isBusy}
          disabled={!isReady || (standard === undefined && !message.trim())}
        >
          <Send aria-hidden />
          {text.send}
        </Button>
      </form>
      <div className="flex min-w-0 flex-col gap-3">
        <p className="font-semibold">{text.preview}</p>
        {preview.data ? (
          <>
            <p className="text-small wrap-anywhere">
              <bdi>{preview.data.subject}</bdi>
            </p>
            {preview.data.attachment && (
              <p className="flex items-center gap-2 text-small">
                <Paperclip aria-hidden className="size-4" />
                {text.attached} <bdi>{preview.data.attachment}</bdi>
              </p>
            )}
            <div className="flex h-150 max-sm:h-120">
              <Screen document={preview.data.html} title={text.preview} width={640} />
            </div>
          </>
        ) : preview.isError ? (
          <p className="text-muted-foreground">{errorText.failed}</p>
        ) : (
          <LoadingRows />
        )}
      </div>
    </div>
  );
}

/** Shows the email as the customer gets it, and sends it. */
export function EmailDialog({
  trigger,
  title,
  ...options
}: {
  trigger: ReactNode;
  title: string;
  owner: Owner;
  /** Where to send it. The preview is below that. */
  path: string;
  to: string;
  /** The answer goes to the address of the request. */
  hasFixedAddress?: boolean;
}) {
  const [isOpen, setOpen] = useState(false);
  return (
    <Dialog size="full" title={title} trigger={trigger} open={isOpen} onOpenChange={setOpen}>
      {isOpen && <Compose hasFixedAddress={false} {...options} onSent={() => setOpen(false)} />}
    </Dialog>
  );
}
