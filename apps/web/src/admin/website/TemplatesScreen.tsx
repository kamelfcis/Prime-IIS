import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingRows,
  type Column,
} from '@prime/design-system';
import type { Language, TemplateId, WebsiteStatus } from '@prime/shared';
import { Eye, LoaderCircle, Undo2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT } from '../errors';
import { useFormatTime } from '../format';
import { PageHeader } from '../PageHeader';
import { useSession } from '../session';
import { PreviewDialog } from './PreviewDialog';
import { TEXT } from './texts';
import aAr from './thumbnails/a-ar.webp';
import aEn from './thumbnails/a-en.webp';
import bAr from './thumbnails/b-ar.webp';
import bEn from './thumbnails/b-en.webp';
import cAr from './thumbnails/c-ar.webp';
import cEn from './thumbnails/c-en.webp';
import {
  usePublish,
  useSwitchTemplate,
  useTemplateName,
  useWebsite,
  type Template,
} from './use-website';

const THUMBNAILS: Record<TemplateId, Record<Language, string>> = {
  a: { ar: aAr, en: aEn },
  b: { ar: bAr, en: bEn },
  c: { ar: cAr, en: cEn },
};

function ConfirmSwitch({
  trigger,
  name,
  confirmLabel,
  onConfirm,
}: {
  trigger: ReactNode;
  name: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}) {
  const text = useText(TEXT);
  return (
    <ConfirmDialog
      trigger={trigger}
      title={text.activateTitle(name)}
      description={text.activateBody}
      confirmLabel={confirmLabel}
      failedMessage={text.notSwitched}
      destructive={false}
      onConfirm={onConfirm}
    />
  );
}

function Changes({ status }: { status: WebsiteStatus }) {
  const text = useText(TEXT);
  const canPublish = useSession().permissions.includes('content.publish');
  const publish = usePublish();
  if (!status.hasChanges) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div>
        <h2 className="font-semibold">{text.changes}</h2>
        <p className="text-small text-muted-foreground">{text.changesBody}</p>
      </div>
      {canPublish && (
        <Button variant="primary" loading={publish.isPending} onClick={() => publish.mutate()}>
          {text.publish}
        </Button>
      )}
    </Card>
  );
}

function TemplateCard({
  template,
  isActive,
  actions,
}: {
  template: Template;
  isActive: boolean;
  actions: ReactNode;
}) {
  const text = useText(TEXT);
  const { language } = useSession();
  const name = useTemplateName()(template);
  return (
    <li className="flex">
      <Card
        className={`flex w-full flex-col overflow-hidden ${isActive ? 'outline-2 outline-primary' : ''}`}
      >
        <img
          src={THUMBNAILS[template.id][language]}
          alt=""
          width={720}
          height={480}
          className="aspect-3/2 w-full border-b object-cover object-top"
        />
        <div className="flex flex-1 flex-col gap-4 p-5">
          <div className="flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lead font-semibold">{name}</h2>
              {isActive && <Badge status="ok">{text.active}</Badge>}
            </div>
            <p className="mt-1 text-small text-muted-foreground">
              {language === 'ar' ? template.descriptionAr : template.descriptionEn}
            </p>
          </div>
          {actions && <div className="flex flex-wrap gap-3 *:flex-1">{actions}</div>}
        </div>
      </Card>
    </li>
  );
}

function History({ status }: { status: WebsiteStatus }) {
  const text = useText(TEXT);
  const formatTime = useFormatTime();
  const nameOf = useTemplateName();
  const show = (id: TemplateId | null) => {
    const template = status.templates.find((item) => item.id === id);
    return template ? nameOf(template) : '';
  };
  const columns: Column<WebsiteStatus['history'][number]>[] = [
    { id: 'to', header: text.template, primary: true, cell: (row) => show(row.to) },
    { id: 'from', header: text.before, cell: (row) => show(row.from) },
    { id: 'reason', header: text.reason, cell: (row) => text.reasons[row.reason] },
    { id: 'who', header: text.who, cell: (row) => row.actorName ?? text.system },
    { id: 'at', header: text.time, cell: (row) => formatTime(row.at) },
  ];
  return (
    <Card>
      <CardHeader title={text.history} />
      <DataTable
        caption={text.history}
        columns={columns}
        rows={status.history}
        rowKey={(row) => row.id}
        empty={<EmptyState title={text.noHistory} />}
      />
    </Card>
  );
}

function Templates({ status }: { status: WebsiteStatus }) {
  const text = useText(TEXT);
  const formatTime = useFormatTime();
  const nameOf = useTemplateName();
  const switchTo = useSwitchTemplate(status);
  const maySwitch = useSession().permissions.includes('templates.activate');
  const [shownId, setShownId] = useState<TemplateId | null>(null);
  const find = (id: TemplateId | null) => status.templates.find((item) => item.id === id) ?? null;
  const [shown, previous] = [find(shownId), find(status.previous)];

  const activate = (template: Template) => (
    <ConfirmSwitch
      trigger={
        <Button variant="primary" aria-label={text.activateOf(nameOf(template))}>
          {text.activate}
        </Button>
      }
      name={nameOf(template)}
      confirmLabel={text.activate}
      onConfirm={async () => {
        await switchTo(template.id);
        setShownId(null);
      }}
    />
  );

  return (
    <>
      <PageHeader
        title={text.title}
        description={text.body}
        actions={
          maySwitch &&
          previous && (
            <ConfirmSwitch
              trigger={
                <Button>
                  <Undo2 aria-hidden />
                  {text.restore(nameOf(previous))}
                </Button>
              }
              name={nameOf(previous)}
              confirmLabel={text.restore(nameOf(previous))}
              onConfirm={() => switchTo(null)}
            />
          )
        }
      />
      {!status.isLive && (
        <p role="status" className="flex items-center gap-2 text-small font-medium">
          <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin" />
          {text.updating}
        </p>
      )}
      <Changes status={status} />
      <ul className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {status.templates.map((template) => (
          <TemplateCard
            key={template.id}
            template={template}
            isActive={template.id === status.active}
            actions={
              maySwitch && (
                <>
                  <Button
                    aria-label={text.previewOf(nameOf(template))}
                    onClick={() => setShownId(template.id)}
                  >
                    <Eye aria-hidden />
                    {text.preview}
                  </Button>
                  {template.id !== status.active && activate(template)}
                </>
              )
            }
          />
        ))}
      </ul>
      {status.publishedAt && (
        <p className="text-small text-muted-foreground">
          {text.lastPublished(formatTime(status.publishedAt))}
        </p>
      )}
      <History status={status} />
      <PreviewDialog
        template={shown}
        onClose={() => setShownId(null)}
        footer={shown && shown.id !== status.active && activate(shown)}
      />
    </>
  );
}

export function TemplatesScreen() {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const website = useWebsite();
  if (website.data) return <Templates status={website.data} />;
  return (
    <>
      <PageHeader title={text.title} description={text.body} />
      <Card>
        {website.isError ? (
          <ErrorState title={errorText.failed} onRetry={() => void website.refetch()} />
        ) : (
          <LoadingRows />
        )}
      </Card>
    </>
  );
}
