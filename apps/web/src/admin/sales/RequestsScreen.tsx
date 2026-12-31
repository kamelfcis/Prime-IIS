import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  LoadingRows,
  Select,
  Textarea,
  toast,
} from '@prime/design-system';
import {
  INQUIRY_PAGE_SIZE,
  INQUIRY_STATUSES,
  inquiryPageSchema,
  inquirySchema,
  quotationSchema,
  type Inquiry,
} from '@prime/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Mail } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ApiError, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { EmailDialog, EmailLog, useEmails } from '../emails/Emails';
import { ERROR_TEXT } from '../errors';
import { useFormatTime } from '../format';
import { PageHeader } from '../PageHeader';
import { WhatsAppIcon } from '../../site/WhatsAppIcon';
import { useSession } from '../session';
import { BackButton, EntryList, Panel, Timeline, useOpened } from './parts';
import { INQUIRY_TONES, QUOTATION_TONES, SALES_TEXT } from './texts';

const PATH = '/v1/inquiries';

/** Enough to recognise the request in the list. */
const shorten = (message: string) =>
  message.length > 90 ? `${message.slice(0, 90).trimEnd()}…` : message;

function Detail({ inquiry, onBack }: { inquiry: Inquiry; onBack: () => void }) {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const client = useQueryClient();
  const navigate = useNavigate();
  const mayQuote = useSession().permissions.includes('quotations.manage');
  const [note, setNote] = useState('');
  const [isBusy, setBusy] = useState(false);
  const at = `${PATH}/${inquiry.id}`;
  const owner = { type: 'inquiries', id: inquiry.id } as const;
  // Until the server can send, the mail program of the person does it
  const sendsEmails = useEmails(owner).data?.isReady ?? false;

  /** Runs one change. Says so when it failed, and shows the newest state either way. */
  async function run(work: () => Promise<void>) {
    if (isBusy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      const isConflict = error instanceof ApiError && error.code === 'conflict';
      toast.error(isConflict ? errorText.changedByOther : errorText.notSaved);
    } finally {
      setBusy(false);
      void refreshAll(client);
    }
  }
  const addNote = (event: FormEvent) => {
    event.preventDefault();
    if (!note.trim()) return;
    void run(async () => {
      await send('POST', `${at}/notes`, inquirySchema, { body: note });
      setNote('');
    });
  };
  const makeOffer = () =>
    run(async () => {
      const { id } = await send('POST', '/v1/quotations', quotationSchema, {
        inquiryId: inquiry.id,
      });
      await navigate(`/admin/quotations?id=${id}`);
    });

  const { phone, email } = inquiry;
  const facts: [string, ReactNode][] = [
    [text.company, inquiry.company],
    [text.contactName, inquiry.contactName],
    [text.phone, phone && <span className="ltr-value">{phone}</span>],
    [text.email, email && <span className="ltr-value">{email}</span>],
    [text.need, text.needs[inquiry.need]],
    [text.language, text.languages[inquiry.language]],
    [text.date, formatTime(inquiry.createdAt)],
  ];
  return (
    <>
      <BackButton onClick={onBack} />
      <PageHeader
        title={inquiry.reference}
        description={inquiry.company || inquiry.contactName || text.unknown}
        actions={
          <>
            {phone && (
              <Button asChild>
                <a
                  href={`https://wa.me/${phone.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <WhatsAppIcon />
                  {text.whatsapp}
                </a>
              </Button>
            )}
            {email &&
              (sendsEmails ? (
                <EmailDialog
                  hasFixedAddress
                  title={text.replyTitle(inquiry.reference)}
                  owner={owner}
                  path={`${at}/reply`}
                  to={email}
                  trigger={
                    <Button>
                      <Mail aria-hidden />
                      {text.reply}
                    </Button>
                  }
                />
              ) : (
                <Button asChild>
                  <a href={`mailto:${email}?subject=${encodeURIComponent(inquiry.reference)}`}>
                    <Mail aria-hidden />
                    {text.reply}
                  </a>
                </Button>
              ))}
            {mayQuote && (
              <Button variant="primary" loading={isBusy} onClick={() => void makeOffer()}>
                <FileText aria-hidden />
                {text.makeOffer}
              </Button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <div className="flex flex-col gap-5">
          <Panel title={text.message}>
            <p className="text-[17px] whitespace-pre-line wrap-anywhere">{inquiry.message}</p>
            <dl className="grid gap-x-8 gap-y-3 border-t pt-5 sm:grid-cols-2">
              {facts
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-small text-muted-foreground">{label}</dt>
                    <dd className="font-medium wrap-anywhere">{value}</dd>
                  </div>
                ))}
            </dl>
          </Panel>
          <Panel title={text.notes}>
            {inquiry.notes.length ? (
              <Timeline
                entries={inquiry.notes.map(({ id, body, authorName, createdAt }) => ({
                  id,
                  what: <span className="font-normal whitespace-pre-line">{body}</span>,
                  who: authorName,
                  createdAt,
                }))}
              />
            ) : (
              <p className="text-muted-foreground">{text.noNotes}</p>
            )}
            <form onSubmit={addNote} className="flex flex-col gap-3">
              <Field label={text.addNote} hint={text.notesHint}>
                {(control) => (
                  <Textarea
                    {...control}
                    rows={3}
                    maxLength={3000}
                    disabled={isBusy}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                )}
              </Field>
              <Button type="submit" className="self-start" disabled={!note.trim() || isBusy}>
                {text.addNote}
              </Button>
            </form>
          </Panel>
        </div>
        <div className="flex flex-col gap-5">
          <Panel title={text.status}>
            <Select
              aria-label={text.status}
              disabled={isBusy}
              value={inquiry.status}
              onValueChange={(status) =>
                void run(async () => {
                  await send('PATCH', `${at}/status`, inquirySchema, {
                    status,
                    current: inquiry.status,
                  });
                })
              }
              options={INQUIRY_STATUSES.map((value) => ({
                value,
                label: text.inquiryStatuses[value],
              }))}
            />
            {inquiry.history.length > 0 && (
              <Timeline
                entries={inquiry.history.map(({ id, from, to, actorName, createdAt }) => ({
                  id,
                  what: text.changed(text.inquiryStatuses[from], text.inquiryStatuses[to]),
                  who: actorName,
                  createdAt,
                }))}
              />
            )}
          </Panel>
          <EmailLog {...owner} />
          {inquiry.quotations.length > 0 && (
            <Panel title={text.offers}>
              <ul className="flex flex-col">
                {inquiry.quotations.map(({ id, reference, status }) => (
                  <li key={id} className="flex items-center justify-between gap-3">
                    {mayQuote ? (
                      <Link
                        to={`/admin/quotations?id=${id}`}
                        className="inline-flex min-h-(--touch) items-center font-semibold underline underline-offset-4"
                      >
                        <bdi>{reference}</bdi>
                      </Link>
                    ) : (
                      <bdi>{reference}</bdi>
                    )}
                    <Badge status={QUOTATION_TONES[status]}>{text.quotationStatuses[status]}</Badge>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

export function RequestsScreen() {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const [id, open] = useOpened();
  const inquiry = useQuery({
    queryKey: [PATH, 'one', id],
    queryFn: ({ signal }) => api(`${PATH}/${id}`, inquirySchema, { signal }),
    enabled: id !== null,
  });
  if (id && inquiry.data) return <Detail inquiry={inquiry.data} onBack={() => open(null)} />;
  return (
    <>
      <PageHeader title={text.requests} description={text.requestsBody} />
      {id ? (
        <>
          <BackButton onClick={() => open(null)} />
          <Card>
            {inquiry.isError ? (
              <ErrorState title={errorText.failed} onRetry={() => void inquiry.refetch()} />
            ) : (
              <LoadingRows />
            )}
          </Card>
        </>
      ) : (
        <EntryList
          path={PATH}
          schema={inquiryPageSchema}
          rowsOf={({ inquiries }) => inquiries}
          totalOf={({ total }) => total}
          pageSize={INQUIRY_PAGE_SIZE}
          statuses={text.inquiryStatuses}
          caption={text.requests}
          empty={text.noRequests}
          nameOf={({ reference }) => reference}
          onOpen={open}
          columns={[
            {
              id: 'number',
              header: text.number,
              cell: (row) => <bdi className="whitespace-nowrap">{row.reference}</bdi>,
            },
            {
              id: 'customer',
              header: text.customer,
              primary: true,
              cell: (row) => row.company || row.contactName || text.unknown,
            },
            { id: 'need', header: text.need, cell: (row) => text.needs[row.need] },
            {
              id: 'message',
              header: text.message,
              cell: (row) => shorten(row.message),
            },
            {
              id: 'date',
              header: text.date,
              cell: (row) => <span className="whitespace-nowrap">{formatTime(row.createdAt)}</span>,
            },
            {
              id: 'status',
              header: text.status,
              cell: (row) => (
                <Badge status={INQUIRY_TONES[row.status]}>{text.inquiryStatuses[row.status]}</Badge>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
