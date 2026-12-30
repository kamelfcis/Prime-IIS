import {
  Badge,
  Button,
  Card,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  toast,
} from '@prime/design-system';
import {
  issuedLinkSchema,
  PROFILE_REQUEST_PAGE_SIZE,
  profileRequestPageSchema,
  profileRequestSchema,
  type ProfileRequest,
} from '@prime/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { api, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { EmailLog, useEmails } from '../emails/Emails';
import { ERROR_TEXT, formErrors } from '../errors';
import { useFormatTime } from '../format';
import { PageHeader } from '../PageHeader';
import { BackButton, EntryList, Panel, useOpened } from '../sales/parts';
import { PROFILE_TEXT } from './texts';

const PATH = '/v1/profile-requests';
const TONES = { pending: 'new', approved: 'ok', rejected: 'no' } as const;

/** The server keeps only a hash of the link, so this is the only time it can be shown. */
function LinkBox({ url }: { url: string }) {
  const text = useText(PROFILE_TEXT);
  const errorText = useText(ERROR_TEXT);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast(text.copied);
    } catch {
      toast.error(errorText.failed);
    }
  }
  return (
    <div role="status" className="flex flex-col gap-3 rounded-md bg-muted p-4">
      <p className="font-semibold">{text.linkOnce}</p>
      <p className="ltr-value text-small wrap-anywhere">{url}</p>
      <Button variant="primary" className="self-start" onClick={() => void copy()}>
        <Copy aria-hidden />
        {text.copy}
      </Button>
    </div>
  );
}

function Detail({ request, onBack }: { request: ProfileRequest; onBack: () => void }) {
  const text = useText(PROFILE_TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const client = useQueryClient();
  const [note, setNote] = useState('');
  const [url, setUrl] = useState<string | null>(null);
  const [isBusy, setBusy] = useState(false);
  const owner = { type: 'profile_requests', id: request.id } as const;
  const sendsEmails = useEmails(owner).data?.isReady ?? false;
  const at = `${PATH}/${request.id}`;
  const { link, status } = request;

  async function run(work: () => Promise<void>) {
    if (isBusy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      const { form, fields } = formErrors(error, errorText);
      toast.error(Object.values(fields)[0] ?? form ?? errorText.failed);
    } finally {
      setBusy(false);
      void refreshAll(client);
    }
  }
  const approve = () =>
    run(async () => {
      const answer = await send('POST', `${at}/approve`, issuedLinkSchema);
      setUrl(answer.url);
      toast(answer.url ? text.approved : text.approvedAndSent);
    });
  const facts: [string, ReactNode][] = [
    [text.email, <span className="ltr-value">{request.email}</span>],
    [text.company, request.company],
    [text.contactName, request.contactName],
    [text.language, text.languages[request.language]],
    [text.date, formatTime(request.createdAt)],
    [text.decidedBy, request.decidedBy],
    [text.note, request.note],
  ];
  return (
    <>
      <BackButton onClick={onBack} />
      <PageHeader title={request.email} description={request.company ?? text.requestTitle} />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <Panel title={text.details}>
          <p>
            <Badge status={TONES[status]}>{text.requestStatuses[status]}</Badge>
          </p>
          <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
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
        <div className="flex flex-col gap-5">
          {status === 'pending' && (
            <Panel title={text.decide}>
              <p>{sendsEmails ? text.approveSends : text.approveShows}</p>
              <Button
                variant="primary"
                className="self-start"
                disabled={isBusy}
                onClick={() => void approve()}
              >
                <Check aria-hidden />
                {text.approve}
              </Button>
              <form
                className="flex flex-col gap-3 border-t pt-5"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    await send('POST', `${at}/reject`, profileRequestSchema, { note });
                    toast(text.rejected);
                  });
                }}
              >
                <Field label={text.rejectNote} hint={text.rejectHint}>
                  {(control) => (
                    <Input
                      {...control}
                      maxLength={500}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                    />
                  )}
                </Field>
                <Button
                  type="submit"
                  variant="destructive-ghost"
                  className="self-start"
                  disabled={isBusy}
                >
                  <X aria-hidden />
                  {text.reject}
                </Button>
              </form>
            </Panel>
          )}
          {status === 'approved' && (
            <Panel title={text.link}>
              {link && (
                <>
                  <p className="font-medium">{link.isOpen ? text.linkOpen : text.linkEnded}</p>
                  <p className="text-small text-muted-foreground">
                    {text.linkState(formatTime(link.expiresAt), link.downloads, link.maxDownloads)}
                  </p>
                </>
              )}
              {url && <LinkBox url={url} />}
              <p className="text-small text-muted-foreground">{text.newLinkBody}</p>
              <Button
                className="self-start"
                disabled={isBusy}
                onClick={() =>
                  void run(async () => {
                    setUrl((await send('POST', `${at}/link`, issuedLinkSchema)).url);
                  })
                }
              >
                <Link2 aria-hidden />
                {text.newLink}
              </Button>
            </Panel>
          )}
          <EmailLog {...owner} />
        </div>
      </div>
    </>
  );
}

export function ProfileRequestsScreen() {
  const text = useText(PROFILE_TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const [id, open] = useOpened();
  const request = useQuery({
    queryKey: [PATH, 'one', id],
    queryFn: ({ signal }) => api(`${PATH}/${id}`, profileRequestSchema, { signal }),
    enabled: id !== null,
  });
  if (id && request.data) {
    return <Detail key={id} request={request.data} onBack={() => open(null)} />;
  }
  return (
    <>
      <PageHeader title={text.requests} description={text.requestsBody} />
      {id ? (
        <>
          <BackButton onClick={() => open(null)} />
          <Card>
            {request.isError ? (
              <ErrorState title={errorText.failed} onRetry={() => void request.refetch()} />
            ) : (
              <LoadingRows />
            )}
          </Card>
        </>
      ) : (
        <EntryList
          path={PATH}
          schema={profileRequestPageSchema}
          rowsOf={({ requests }) => requests}
          totalOf={({ total }) => total}
          pageSize={PROFILE_REQUEST_PAGE_SIZE}
          statuses={text.requestStatuses}
          caption={text.requests}
          empty={text.noRequests}
          nameOf={({ email }) => email}
          onOpen={open}
          columns={[
            {
              id: 'email',
              header: text.email,
              primary: true,
              cell: (row) => <bdi className="wrap-anywhere">{row.email}</bdi>,
            },
            { id: 'language', header: text.language, cell: (row) => text.languages[row.language] },
            {
              id: 'date',
              header: text.date,
              cell: (row) => <span className="whitespace-nowrap">{formatTime(row.createdAt)}</span>,
            },
            {
              id: 'downloads',
              header: text.downloads,
              cell: (row) => <bdi>{row.link?.downloads ?? '-'}</bdi>,
            },
            {
              id: 'status',
              header: text.status,
              cell: (row) => (
                <Badge status={TONES[row.status]}>{text.requestStatuses[row.status]}</Badge>
              ),
            },
          ]}
        />
      )}
    </>
  );
}
