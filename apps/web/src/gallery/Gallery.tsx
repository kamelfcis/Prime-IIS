import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  DataTable,
  Dialog,
  Drawer,
  DropdownItem,
  DropdownMenu,
  DropdownSeparator,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  MediaPicker,
  Pagination,
  Select,
  Switch,
  Tabs,
  Textarea,
  toast,
  Toaster,
  Tooltip,
  UiProvider,
  type Column,
} from '@prime/design-system';
import { DEFAULT_LANGUAGE, isLanguage } from '@prime/shared';
import { Ellipsis, Info, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import symbol from '../assets/PRIME-IIS_symbol_color.svg';
import { useDocument } from '../lib/i18n';
import { SiteHeader } from '../site/SiteHeader';
import { GALLERY_TEXT, type SampleRow } from './texts';

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="flex flex-wrap items-start gap-3">{children}</CardBody>
    </Card>
  );
}

/** Every component in its states, in one language. For development and visual tests. */
export function Gallery() {
  const { lang } = useParams();
  const language = isLanguage(lang) ? lang : DEFAULT_LANGUAGE;
  const text = GALLERY_TEXT[language];
  const [page, setPage] = useState(2);
  const [picked, setPicked] = useState('m1');
  useDocument(language, 'dashboard');

  const columns: Column<SampleRow>[] = [
    { id: 'name', header: text.table.name, cell: (row) => row.name, primary: true },
    {
      id: 'part',
      header: text.table.part,
      cell: (row) => <span className="ltr-value">{row.part}</span>,
    },
    {
      id: 'status',
      header: text.table.status,
      cell: (row) => <Badge status={row.status}>{text.statuses[row.status]}</Badge>,
    },
    { id: 'quantity', header: text.table.quantity, cell: (row) => row.quantity, numeric: true },
  ];

  return (
    <UiProvider language={language}>
      <main className="mx-auto flex max-w-(--dashboard-content) flex-col gap-6 px-4 py-8 md:px-7">
        <title>{text.title}</title>
        <h1 className="text-[30px] leading-tight font-bold">{text.title}</h1>
        <p className="text-muted-foreground">{text.note}</p>

        <Group title="Button">
          <Button variant="primary">
            <Plus aria-hidden />
            {text.save}
          </Button>
          <Button>{text.edit}</Button>
          <Button variant="dark">{text.edit}</Button>
          <Button variant="ghost">{text.edit}</Button>
          <Button variant="destructive">{text.remove}</Button>
          <Button variant="destructive-ghost">{text.remove}</Button>
          <Button variant="primary" loading>
            {text.save}
          </Button>
          <Button disabled>{text.edit}</Button>
          <Button size="icon" aria-label={text.edit}>
            <Pencil aria-hidden />
          </Button>
        </Group>

        <Card>
          <CardHeader title="Input, Textarea, Select, Switch" />
          <CardBody className="grid gap-5 md:grid-cols-2">
            <Field label={text.name} hint={text.nameHint} required>
              {(control) => <Input {...control} defaultValue={text.nameValue} />}
            </Field>
            <Field label={text.email} error={text.emailError}>
              {(control) => <Input {...control} type="email" defaultValue="name@example" />}
            </Field>
            <Field label={text.category}>
              {({ required, ...control }) => (
                <Select
                  {...control}
                  required={required}
                  options={text.categories}
                  placeholder={text.choose}
                />
              )}
            </Field>
            <Field label={text.locked}>
              {(control) => <Input {...control} disabled defaultValue="PIIS-2026-001" dir="ltr" />}
            </Field>
            <Field label={text.description} className="md:col-span-2">
              {(control) => <Textarea {...control} />}
            </Field>
            <div className="flex items-center gap-3">
              <Switch id="shown" defaultChecked />
              <label htmlFor="shown">{text.visible}</label>
              <Switch aria-label={text.visible} />
              <Switch aria-label={text.visible} disabled />
            </div>
          </CardBody>
        </Card>

        <Group title="Badge">
          {(['neutral', 'new', 'wait', 'ok', 'no'] as const).map((status) => (
            <Badge key={status} status={status}>
              {text.statuses[status]}
            </Badge>
          ))}
        </Group>

        <Card>
          <CardHeader title="Table, Pagination" />
          <DataTable
            caption={text.table.caption}
            columns={columns}
            rows={text.rows}
            rowKey={(row) => row.part}
            actionsLabel={text.actions}
            empty={null}
            actions={(row) => (
              <DropdownMenu
                trigger={
                  <Button variant="ghost" size="icon" aria-label={`${text.actions}: ${row.name}`}>
                    <Ellipsis aria-hidden />
                  </Button>
                }
              >
                <DropdownItem>
                  <Pencil aria-hidden />
                  {text.edit}
                </DropdownItem>
                <DropdownSeparator />
                <DropdownItem destructive>
                  <Trash2 aria-hidden />
                  {text.remove}
                </DropdownItem>
              </DropdownMenu>
            )}
          />
          <Pagination page={page} totalPages={5} onPageChange={setPage} />
        </Card>

        <Group title="Dialog, Drawer, Confirm, Media picker, Toast, Tooltip">
          <Dialog
            trigger={<Button>{text.openDialog}</Button>}
            title={text.openDialog}
            description={text.note}
            footer={<Button variant="primary">{text.save}</Button>}
          >
            <Field label={text.name}>{(control) => <Input {...control} />}</Field>
          </Dialog>
          <Drawer trigger={<Button>{text.openDrawer}</Button>} title={text.openDrawer}>
            <p className="p-5">{text.note}</p>
          </Drawer>
          <ConfirmDialog
            trigger={<Button variant="destructive-ghost">{text.remove}</Button>}
            title={text.confirmTitle}
            description={text.confirmBody}
            confirmLabel={text.remove}
            failedMessage={text.failed}
            onConfirm={() => Promise.reject(new Error('sample failure'))}
          />
          <MediaPicker
            trigger={<Button>{text.picture}</Button>}
            status="ready"
            selectedId={picked}
            onSelect={(item) => setPicked(item.id)}
            onRetry={() => {}}
            items={['m1', 'm2', 'm3'].map((id) => ({
              id,
              thumbnailUrl: symbol,
              alt: `${text.picture} ${id}`,
            }))}
          />
          <Button onClick={() => toast(text.saved)}>{text.showToast}</Button>
          <Tooltip label={text.tip}>
            <Button size="icon" aria-label={text.tip}>
              <Info aria-hidden />
            </Button>
          </Tooltip>
        </Group>

        <Card>
          <CardHeader title="Tabs" />
          <CardBody>
            <Tabs
              label="Tabs"
              tabs={[
                { value: 'a', label: text.edit, content: <p>{text.note}</p> },
                { value: 'b', label: text.description, content: <p>{text.nameHint}</p> },
              ]}
            />
          </CardBody>
        </Card>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader title="Loading" />
            <LoadingRows />
          </Card>
          <Card>
            <CardHeader title="Empty" />
            <EmptyState
              title={text.emptyTitle}
              body={text.emptyBody}
              action={<Button variant="primary">{text.save}</Button>}
            />
          </Card>
          <Card>
            <CardHeader title="Error" />
            <ErrorState body={text.failed} onRetry={() => {}} />
          </Card>
        </div>

        <Card className="overflow-hidden">
          <CardHeader title="Dark header (template B)" />
          <div className="on-dark bg-navy-950">
            <SiteHeader tone="dark" />
          </div>
        </Card>
      </main>
      <Toaster />
    </UiProvider>
  );
}
