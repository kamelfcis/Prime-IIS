import {
  Button,
  ConfirmDialog,
  Dialog,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  toast,
} from '@prime/design-system';
import { mediaDetailSchema, PICTURE_TYPES, type MediaDetail, type MediaItem } from '@prime/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { api, noAnswer, send, sendFile } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT } from '../errors';
import { formatBytes } from '../format';
import { useSession } from '../session';
import { fileError, MEDIA_TEXT } from './texts';
import { checkFile, MEDIA_KEY } from './use-media';

function Uses({ uses }: { uses: MediaDetail['uses'] }) {
  const text = useText(MEDIA_TEXT);
  const { language } = useSession();
  if (!uses.length) return <p className="text-muted-foreground">{text.unused}</p>;
  return (
    <ul className="list-disc ps-5">
      {uses.map(({ table, id, nameAr, nameEn }) => {
        const name = language === 'ar' ? nameAr : nameEn;
        return (
          <li key={`${table} ${id}`}>
            {text.places[table] ?? table}
            {name && (
              <>
                : <bdi>{name}</bdi>
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Details({ item, onClose }: { item: MediaDetail; onClose: () => void }) {
  const text = useText(MEDIA_TEXT);
  const errorText = useText(ERROR_TEXT);
  const { language } = useSession();
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const reload = () => client.invalidateQueries({ queryKey: MEDIA_KEY });

  const describe = useMutation({
    mutationFn: (body: unknown) => send('PATCH', `/v1/media/${item.id}`, mediaDetailSchema, body),
    onSuccess: async () => {
      await reload();
      toast(text.saved);
    },
  });
  const replace = useMutation({
    mutationFn: async (file: File) => {
      checkFile(file);
      return sendFile('PUT', `/v1/media/${item.id}/file`, mediaDetailSchema, file);
    },
    onSuccess: async () => {
      await reload();
      toast(text.replaced);
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    describe.mutate(Object.fromEntries(new FormData(event.currentTarget)));
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(item.url);
      toast(text.copied);
    } catch {
      toast.error(errorText.failed);
    }
  }

  const isLogo = item.sources.length === 0;
  const facts = [
    [text.file, <bdi key="file">{item.filename}</bdi>],
    [text.folder, text.folders[item.folder]],
    ...(item.width
      ? [
          [
            text.size,
            <span key="size" className="ltr-value">{`${item.width} × ${item.height}`}</span>,
          ],
        ]
      : []),
    [
      text.weight,
      <span key="weight" className="ltr-value">
        {formatBytes(item.sizeBytes)}
      </span>,
    ],
  ] as const;

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-4">
        <img
          src={item.url}
          alt={language === 'ar' ? item.altAr : item.altEn}
          className={`max-h-80 w-full rounded-md object-contain ${isLogo ? 'bg-steel-400 p-6' : 'bg-muted'}`}
        />
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-small">
          {facts.map(([label, value]) => (
            <div key={String(label)} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void copy()}>
            <Copy aria-hidden />
            {text.copy}
          </Button>
          <Button asChild variant="ghost" size="icon">
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              aria-label={text.open(item.filename)}
            >
              <ExternalLink aria-hidden className="rtl:-scale-x-100" />
            </a>
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-6">
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field label={text.altAr}>
            {(control) => (
              <Input
                {...control}
                name="altAr"
                dir="rtl"
                defaultValue={item.altAr}
                maxLength={300}
              />
            )}
          </Field>
          <Field label={text.altEn} hint={text.altHint}>
            {(control) => (
              <Input
                {...control}
                name="altEn"
                dir="ltr"
                defaultValue={item.altEn}
                maxLength={300}
              />
            )}
          </Field>
          {describe.isError && (
            <p role="alert" className="text-small font-medium text-destructive">
              {errorText.notSaved}
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            loading={describe.isPending}
            className="self-start"
          >
            {text.save}
          </Button>
        </form>

        <section className="flex flex-col gap-3 border-t pt-5 text-small">
          <h3 className="text-body font-semibold">{text.uses}</h3>
          <Uses uses={item.uses} />
          {item.uses.length > 0 && <p className="text-muted-foreground">{text.replaceHint}</p>}
          {replace.isError && (
            <p role="alert" className="font-medium text-destructive">
              {fileError(replace.error, language)}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button loading={replace.isPending} onClick={() => input.current?.click()}>
              {!replace.isPending && <RefreshCw aria-hidden />}
              {text.replace}
            </Button>
            <input
              ref={input}
              type="file"
              hidden
              accept={PICTURE_TYPES.join(',')}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) replace.mutate(file);
                event.target.value = '';
              }}
            />
            {item.uses.length === 0 && (
              <ConfirmDialog
                trigger={<Button variant="destructive-ghost">{text.delete}</Button>}
                title={text.deleteTitle}
                description={text.deleteBody(item.filename)}
                confirmLabel={text.delete}
                failedMessage={errorText.failed}
                onConfirm={async () => {
                  await send('DELETE', `/v1/media/${item.id}`, noAnswer);
                  onClose();
                  await client.invalidateQueries({ queryKey: [...MEDIA_KEY, 'list'] });
                  toast(text.deleted);
                }}
              />
            )}
          </div>
          {item.uses.length > 0 && <p className="text-muted-foreground">{text.usedNoDelete}</p>}
        </section>
      </div>
    </div>
  );
}

export function MediaDialog({ item, onClose }: { item: MediaItem | null; onClose: () => void }) {
  const text = useText(MEDIA_TEXT);
  const errorText = useText(ERROR_TEXT);
  const id = item?.id ?? '';
  const detail = useQuery({
    queryKey: [...MEDIA_KEY, 'detail', id],
    queryFn: ({ signal }) => api(`/v1/media/${id}`, mediaDetailSchema, { signal }),
    enabled: Boolean(id),
  });
  return (
    <Dialog title={text.details} size="large" open={Boolean(item)} onOpenChange={onClose}>
      {detail.data ? (
        <Details key={detail.data.url} item={detail.data} onClose={onClose} />
      ) : detail.isError ? (
        <ErrorState title={errorText.failed} onRetry={() => void detail.refetch()} />
      ) : (
        <LoadingRows />
      )}
    </Dialog>
  );
}
