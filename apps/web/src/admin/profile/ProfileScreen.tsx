import {
  Badge,
  Button,
  Card,
  cn,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  LoadingRows,
  Select,
  Switch,
  toast,
  useMediaQuery,
} from '@prime/design-system';
import {
  LANGUAGES,
  profileSchema,
  profileVersionsSchema,
  quotationPreviewSchema,
  type Language,
  type Profile,
  type ProfileContent,
  type ProfileVersion,
} from '@prime/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Check, Download, Eye, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, downloadFile, noAnswer, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { FormEnd, FormFields, PictureField, TextControl } from '../content/fields';
import { useEntityForm, type Form } from '../content/use-form';
import { ERROR_TEXT, formErrors } from '../errors';
import { useSettled } from '../media/use-media';
import { PageHeader } from '../PageHeader';
import { Panel } from '../sales/parts';
import { useSession } from '../session';
import { Screen } from '../website/PreviewDialog';
import { PROFILE_TEXT } from './texts';

const PATH = '/v1/profiles';
type Page = Profile['pages'][number];

function Paper({
  profile,
  content,
  page,
}: {
  profile: Profile;
  content: ProfileContent;
  page: string;
}) {
  const text = useText(PROFILE_TEXT);
  const errorText = useText(ERROR_TEXT);
  // Not with every letter
  const typed = useSettled(JSON.stringify({ content, page }));
  const paper = useQuery({
    queryKey: [PATH, 'paper', profile.id, typed],
    queryFn: () =>
      send(
        'POST',
        `${PATH}/${profile.id}/preview`,
        quotationPreviewSchema,
        JSON.parse(typed) as object,
      ),
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 60_000,
  });
  if (paper.data) return <Screen document={paper.data.html} title={text.preview} width={794} />;
  return paper.isError ? (
    <ErrorState title={errorText.failed} onRetry={() => void paper.refetch()} />
  ) : (
    <LoadingRows />
  );
}

function PageList({
  pages,
  form,
  isLocked,
  current,
  onChoose,
}: {
  pages: readonly Page[];
  form: Form<ProfileContent>;
  isLocked: boolean;
  current: string;
  onChoose: (id: string) => void;
}) {
  const text = useText(PROFILE_TEXT);
  const { hidden } = form.values;
  const order = pages.map(({ id }) => id);
  function move(id: string, by: 1 | -1) {
    const next = order.filter((other) => other !== id);
    next.splice(order.indexOf(id) + by, 0, id);
    form.set('order', next);
  }
  return (
    <Panel title={text.pages}>
      <ol className="flex flex-col">
        {pages.map(({ id, title, canHide }, index) => {
          const isHidden = hidden.includes(id);
          return (
            <li
              key={id}
              className={cn(
                // The buttons go below the name when there is no room for whole words
                'flex min-h-14 flex-wrap items-center gap-1 border-t first:border-t-0',
                id === current && 'bg-row-hover',
              )}
            >
              <button
                type="button"
                aria-current={id === current}
                onClick={() => onChoose(id)}
                className={cn(
                  'flex min-h-(--touch) flex-[1_1_9rem] items-center gap-3 px-3 text-start font-medium -outline-offset-2',
                  id === current && 'font-bold',
                )}
              >
                <bdi className="w-6 shrink-0 text-small text-muted-foreground tabular-nums">
                  {index + 1}
                </bdi>
                <span className="wrap-break-word">{title}</span>
                {isHidden && <Badge>{text.hiddenPage}</Badge>}
              </button>
              {canHide && !isLocked && (
                <div className="ms-auto flex items-center gap-1 pe-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={text.up(title)}
                    disabled={!pages[index - 1]?.canHide}
                    onClick={() => move(id, -1)}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={text.down(title)}
                    disabled={!pages[index + 1]?.canHide}
                    onClick={() => move(id, 1)}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Switch
                    aria-label={text.showPage(title)}
                    checked={!isHidden}
                    onCheckedChange={(isShown) =>
                      form.set(
                        'hidden',
                        isShown ? hidden.filter((other) => other !== id) : [...hidden, id],
                      )
                    }
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!isLocked && <p className="text-small text-muted-foreground">{text.fixed}</p>}
    </Panel>
  );
}

function PageFields({
  page,
  form,
  language,
}: {
  page: Page;
  form: Form<ProfileContent>;
  language: Language;
}) {
  const text = useText(PROFILE_TEXT);
  const { texts, pictures } = form.values;
  /** A version holds only what differs from the approved pages. */
  function change(kind: 'texts' | 'pictures', key: string, value: string | null, approved: string) {
    const rest = Object.fromEntries(
      Object.entries(form.values[kind]).filter(([other]) => other !== key),
    );
    form.set(kind, value === null || value === approved ? rest : { ...rest, [key]: value });
  }
  return (
    <Panel title={text.textsOf(page.title)}>
      {!page.texts.length && !page.pictures.length && (
        <p className="text-muted-foreground">{text.noContent}</p>
      )}
      {page.pictures.map(({ key, approvedId, picture }, index) => (
        <PictureField
          key={key}
          label={text.picture(index + 1)}
          stored={picture}
          value={pictures[key] ?? approvedId}
          onChange={(id) => change('pictures', key, id, approvedId)}
          removeLabel={key in pictures ? text.reset : null}
          error={form.errors[`pictures.${key}`]}
        />
      ))}
      {page.texts.map(({ key, approved }, index) => (
        <div key={key} className="flex flex-col items-start gap-1 *:first:self-stretch">
          <Field label={text.text(index + 1)} error={form.errors[`texts.${key}`]}>
            {(control) => (
              <TextControl
                control={{ ...control, maxLength: 2000 }}
                language={language}
                rows={
                  approved.length > 60 ? Math.min(6, Math.ceil(approved.length / 50)) : undefined
                }
                value={texts[key] ?? approved}
                onChange={(value) => change('texts', key, value, approved)}
              />
            )}
          </Field>
          {key in texts && (
            <Button variant="ghost" onClick={() => change('texts', key, null, approved)}>
              <RotateCcw aria-hidden />
              {text.reset}
            </Button>
          )}
        </div>
      ))}
    </Panel>
  );
}

function Editor({ profile, onLeave }: { profile: Profile; onLeave: () => void }) {
  const text = useText(PROFILE_TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  const mayApprove = useSession().permissions.includes('profiles.approve');
  const hasRoom = useMediaQuery('(min-width: 1280px)');
  const [isPaperOpen, setPaperOpen] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [chosen, setChosen] = useState(profile.pages[0]?.id ?? '');
  const at = `${PATH}/${profile.id}`;
  const isLocked = profile.status !== 'draft';

  const form = useEntityForm<ProfileContent>(
    { values: profile.content, updatedAt: profile.updatedAt },
    async (content, seenAt) => {
      try {
        const saved = await send('PUT', at, profileSchema, { content, seenAt });
        return { values: saved.content, updatedAt: saved.updatedAt };
      } finally {
        await refreshAll(client);
      }
    },
    text.saved,
  );
  const { values } = form;
  const pages = values.order.flatMap((id) => profile.pages.find((page) => page.id === id) ?? []);
  const page = pages.find(({ id }) => id === chosen);

  async function run(work: () => Promise<void>) {
    if (isBusy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      const { form: message, fields } = formErrors(error, errorText);
      toast.error(message ?? Object.values(fields)[0] ?? errorText.failed);
    } finally {
      setBusy(false);
      void refreshAll(client);
    }
  }
  const paper = <Paper profile={profile} content={values} page={chosen} />;
  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        {!hasRoom && (
          <Button onClick={() => setPaperOpen(true)}>
            <Eye aria-hidden />
            {text.preview}
          </Button>
        )}
        <Button
          loading={isBusy}
          disabled={form.isDirty}
          onClick={() =>
            void run(() =>
              downloadFile(
                `${at}/pdf`,
                `PRIME-IIS-profile-${profile.language}-v${profile.version}.pdf`,
              ),
            )
          }
        >
          <Download aria-hidden />
          {text.pdf}
        </Button>
        {!isLocked && mayApprove && (
          <ConfirmDialog
            trigger={
              <Button variant="primary" disabled={form.isDirty || isBusy}>
                <Check aria-hidden />
                {text.approveVersion}
              </Button>
            }
            title={text.approveTitle}
            description={text.approveBody}
            confirmLabel={text.approveVersion}
            failedMessage={errorText.failed}
            onConfirm={() =>
              run(async () => {
                await send('POST', `${at}/approve`, profileSchema, { seenAt: profile.updatedAt });
                toast(text.versionApproved);
              })
            }
          />
        )}
        {isLocked && mayApprove && !profile.isActive && (
          <Button
            disabled={isBusy}
            onClick={() =>
              void run(async () => {
                await send('POST', `${at}/activate`, profileSchema);
                toast(text.activated);
              })
            }
          >
            <RotateCcw aria-hidden />
            {text.activate}
          </Button>
        )}
        {form.isDirty && <p className="text-muted-foreground">{text.saveFirst}</p>}
        {isLocked && <p className="text-muted-foreground">{text.readOnly}</p>}
      </div>
      <form
        noValidate
        onSubmit={(event) => void form.submit(event)}
        className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2 xl:grid-cols-[4fr_4fr_5fr]"
      >
        <FormFields isSaving={form.isSaving}>
          <PageList
            pages={pages}
            form={form}
            isLocked={isLocked}
            current={chosen}
            onChoose={setChosen}
          />
        </FormFields>
        <div className="flex min-w-0 flex-col gap-5">
          {page && (
            <FormFields isSaving={form.isSaving || isLocked}>
              <PageFields key={page.id} page={page} form={form} language={profile.language} />
            </FormFields>
          )}
          {!isLocked && (
            <FormEnd form={form}>
              <ConfirmDialog
                trigger={
                  <Button variant="destructive-ghost">
                    <Trash2 aria-hidden />
                    {text.remove}
                  </Button>
                }
                title={text.removeTitle}
                description={text.removeBody}
                confirmLabel={text.remove}
                failedMessage={errorText.failed}
                onConfirm={() =>
                  run(async () => {
                    await send('DELETE', at, noAnswer);
                    form.release();
                    onLeave();
                    toast(text.removed);
                  })
                }
              />
            </FormEnd>
          )}
        </div>
        {hasRoom ? (
          <Card className="sticky top-23 flex h-[calc(100dvh-112px)] min-h-120 flex-col p-4">
            {paper}
          </Card>
        ) : (
          <Dialog
            size="large"
            title={page?.title ?? text.preview}
            open={isPaperOpen}
            onOpenChange={() => setPaperOpen(false)}
          >
            <div className="flex h-[70dvh] flex-col">{isPaperOpen && paper}</div>
          </Dialog>
        )}
      </form>
    </>
  );
}

/** The draft that is being worked on, or else the one that customers get. */
const mainVersion = (versions: readonly ProfileVersion[]) =>
  versions.find(({ status }) => status === 'draft') ??
  versions.find(({ isActive }) => isActive) ??
  versions[0];

export function ProfileScreen() {
  const text = useText(PROFILE_TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [isBusy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: [PATH, 'list'],
    queryFn: ({ signal }) => api(PATH, profileVersionsSchema, { signal }),
  });
  const versions = list.data?.versions ?? [];
  const opened = versions.find(({ id }) => id === params.get('id'));
  const language =
    opened?.language ?? LANGUAGES.find((known) => known === params.get('lang')) ?? 'ar';
  const mine = versions.filter((version) => version.language === language);
  const id = (opened ?? mainVersion(mine))?.id;
  const profile = useQuery({
    queryKey: [PATH, 'one', id],
    queryFn: ({ signal }) => api(`${PATH}/${id}`, profileSchema, { signal }),
    enabled: id !== undefined,
  });

  async function start() {
    setBusy(true);
    try {
      const created = await send('POST', PATH, profileSchema, { language });
      await refreshAll(client);
      setParams({ id: created.id });
    } catch {
      toast.error(errorText.notSaved);
    } finally {
      setBusy(false);
    }
  }
  const stateOf = ({ isActive, status }: ProfileVersion) =>
    text.states[isActive ? 'active' : status === 'draft' ? 'draft' : 'approved'];
  return (
    <>
      <PageHeader
        title={text.profile}
        description={text.profileBody}
        actions={
          mine.length > 0 && (
            <Button loading={isBusy} onClick={() => void start()}>
              <Plus aria-hidden />
              {text.newVersion}
            </Button>
          )
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label={text.language} className="flex rounded-md bg-muted p-1">
          {LANGUAGES.map((value) => (
            <Button
              key={value}
              variant={value === language ? 'dark' : 'ghost'}
              aria-pressed={value === language}
              onClick={() => setParams({ lang: value })}
            >
              {text.languages[value]}
            </Button>
          ))}
        </div>
        {id && (
          <Select
            aria-label={text.versions}
            className="w-80 max-w-full"
            value={id}
            onValueChange={(value) => setParams({ id: value })}
            options={mine.map((version) => ({
              value: version.id,
              label: text.version(version.version, stateOf(version)),
            }))}
          />
        )}
      </div>
      {(list.isError && !list.data) || (id && profile.isError && !profile.data) ? (
        <Card>
          <ErrorState
            title={errorText.failed}
            onRetry={() => void (list.isError ? list : profile).refetch()}
          />
        </Card>
      ) : list.data && !id ? (
        <Card>
          <EmptyState
            title={text.none}
            body={text.noneBody}
            action={
              <Button variant="primary" loading={isBusy} onClick={() => void start()}>
                {text.start}
              </Button>
            }
          />
        </Card>
      ) : profile.data ? (
        <Editor
          key={profile.data.id}
          profile={profile.data}
          onLeave={() => setParams({ lang: language })}
        />
      ) : (
        <Card>
          <LoadingRows />
        </Card>
      )}
    </>
  );
}
