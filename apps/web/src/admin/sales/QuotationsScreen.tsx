import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  Select,
  Textarea,
  toast,
  useMediaQuery,
} from '@prime/design-system';
import {
  documentLinkSchema,
  formatMoney,
  NEXT_QUOTATION_STATUSES,
  QUOTATION_PAGE_SIZE,
  quotationInputSchema,
  quotationPageSchema,
  quotationPreviewSchema,
  quotationSchema,
  QUOTE_CURRENCIES,
  totalsOf,
  type Quotation,
  type QuotationForm,
  type QuotationStatus,
} from '@prime/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, Eye, Mail, Plus, Stamp, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, noAnswer, send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { Columns, FormEnd, FormFields } from '../content/fields';
import { useEntityForm, type Form } from '../content/use-form';
import { EmailDialog, EmailLog } from '../emails/Emails';
import { ERROR_TEXT, formErrors } from '../errors';
import { useSettled } from '../media/use-media';
import { PageHeader } from '../PageHeader';
import { Screen } from '../website/PreviewDialog';
import { BackButton, EntryList, Panel, Timeline, useOpened } from './parts';
import { QUOTATION_TONES, SALES_TEXT } from './texts';

const PATH = '/v1/quotations';
const PAPER_WIDTH = 794;
type Items = QuotationForm['items'];

/** The fields that are one line or one paragraph of text. */
type TextName =
  | 'customerCompany'
  | 'customerContact'
  | 'customerPhone'
  | 'customerEmail'
  | 'customerAddress'
  | 'validUntil'
  | 'leadTime'
  | 'discount'
  | 'tax'
  | 'paymentTerms'
  | 'conditions';

function TextField({
  form,
  name,
  label,
  type = 'text',
  rows,
  required = false,
}: {
  form: Form<QuotationForm>;
  name: TextName;
  label: string;
  type?: 'text' | 'tel' | 'email' | 'date' | 'decimal';
  rows?: number;
  required?: boolean;
}) {
  return (
    <Field label={label} error={form.errors[name]} required={required}>
      {(control) => {
        const props = {
          ...control,
          value: String(form.values[name] ?? ''),
          onChange: (event: { target: { value: string } }) => form.set(name, event.target.value),
        };
        if (rows) return <Textarea {...props} rows={rows} />;
        return type === 'decimal' ? (
          <Input {...props} inputMode="decimal" dir="ltr" className="rtl:text-end" />
        ) : (
          <Input {...props} type={type} />
        );
      }}
    </Field>
  );
}

function ItemFields({ form }: { form: Form<QuotationForm> }) {
  const text = useText(SALES_TEXT);
  const { items } = form.values;
  const change = (at: number, part: Partial<Items[number]>) =>
    form.set(
      'items',
      items.map((item, index) => (index === at ? { ...item, ...part } : item)),
    );
  return (
    <>
      {items.map((item, index) => {
        const field = (
          name: 'description' | 'partNumber' | 'quantity' | 'unitPrice',
          isNumber = false,
        ) => (
          <Field
            label={text[name]}
            required={name !== 'partNumber'}
            error={form.errors[`items.${index}.${name}`]}
          >
            {(control) => (
              <Input
                {...control}
                {...(isNumber ? { inputMode: 'decimal' as const } : {})}
                {...(name === 'description' ? {} : { dir: 'ltr', className: 'rtl:text-end' })}
                value={item[name] ?? ''}
                onChange={(event) => change(index, { [name]: event.target.value })}
              />
            )}
          </Field>
        );
        return (
          // Items have no name of their own, and new ones only join at the end
          <fieldset key={index} className="flex flex-col gap-4 border-b pb-5">
            <legend className="float-start mb-1 flex w-full items-center justify-between font-semibold">
              {text.item(index + 1)}
              <Button
                variant="destructive-ghost"
                size="icon"
                aria-label={text.removeItem(index + 1)}
                onClick={() =>
                  form.set(
                    'items',
                    items.filter((_, at) => at !== index),
                  )
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </legend>
            {field('description')}
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1.4fr]">
              {field('partNumber')}
              {field('quantity', true)}
              {field('unitPrice', true)}
            </div>
          </fieldset>
        );
      })}
      {form.errors.items && (
        <p role="alert" className="text-small font-medium text-destructive">
          {form.errors.items}
        </p>
      )}
      <Button
        className="self-start"
        onClick={() =>
          form.set('items', [
            ...items,
            { description: '', partNumber: '', quantity: '1', unitPrice: '' },
          ])
        }
      >
        <Plus aria-hidden />
        {text.addItem}
      </Button>
    </>
  );
}

/** Drawn by the server, exactly like the PDF. */
function Paper({ quotation, values }: { quotation: Quotation; values: QuotationForm }) {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const isDraft = quotation.status === 'draft';
  // Not with every letter
  const typed = useSettled(JSON.stringify(isDraft ? values : {}));
  const paper = useQuery({
    queryKey: [PATH, 'paper', quotation.id, quotation.status, typed],
    queryFn: () =>
      send(
        'POST',
        `${PATH}/${quotation.id}/preview`,
        quotationPreviewSchema,
        JSON.parse(typed) as object,
      ),
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 60_000,
  });
  return (
    <div className="flex h-full flex-col gap-3">
      {paper.isError && (
        <p role="status" className="text-small text-muted-foreground">
          {formErrors(paper.error, errorText).form ?? text.previewWaits}
        </p>
      )}
      {paper.data ? (
        <Screen document={paper.data.html} title={text.preview} width={PAPER_WIDTH} />
      ) : (
        !paper.isError && <LoadingRows />
      )}
    </div>
  );
}

function NextStatus({ quotation, onDone }: { quotation: Quotation; onDone: () => void }) {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const next = NEXT_QUOTATION_STATUSES[quotation.status];
  const [chosen, setChosen] = useState<QuotationStatus | null>(null);
  const [note, setNote] = useState('');
  const [isBusy, setBusy] = useState(false);
  const status = next.find((known) => known === chosen) ?? next[0];
  if (!status) return null;
  async function apply() {
    setBusy(true);
    try {
      await send('PATCH', `${PATH}/${quotation.id}/status`, quotationSchema, {
        status,
        current: quotation.status,
        note,
      });
      setNote('');
    } catch {
      toast.error(errorText.notSaved);
    } finally {
      setBusy(false);
      onDone();
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <Field label={text.nextStatus}>
        {(control) => (
          <Select
            {...control}
            value={status}
            onValueChange={(value) => setChosen(next.find((known) => known === value) ?? null)}
            options={next.map((value) => ({ value, label: text.quotationStatuses[value] }))}
          />
        )}
      </Field>
      <Field label={text.note}>
        {(control) => (
          <Input
            {...control}
            maxLength={500}
            disabled={isBusy}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
      <Button className="self-start" loading={isBusy} onClick={() => void apply()}>
        {text.apply}
      </Button>
    </div>
  );
}

function Editor({ quotation, open }: { quotation: Quotation; open: (id: string | null) => void }) {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  const hasRoom = useMediaQuery('(min-width: 1280px)');
  const [isPaperOpen, setPaperOpen] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const { id, reference, status, revisionOf } = quotation;
  const isDraft = status === 'draft';
  const refresh = () => void refreshAll(client);

  const form = useEntityForm<QuotationForm>(
    quotation,
    async (values, seenAt) => {
      try {
        return await send('PUT', `${PATH}/${id}`, quotationSchema, { ...values, seenAt });
      } finally {
        // Issuing right after needs the new version
        await refreshAll(client);
      }
    },
    text.saved,
  );
  const { values } = form;
  const read = quotationInputSchema.safeParse(values);
  const total = isDraft
    ? read.success
      ? totalsOf(read.data).totalMinor
      : null
    : quotation.totals.totalMinor;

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
      refresh();
    }
  }
  const download = () =>
    run(async () => {
      const { url } = await send('POST', `${PATH}/${id}/pdf`, documentLinkSchema);
      window.location.assign(url);
    });
  const duplicate = () =>
    run(async () => {
      const copy = await send('POST', `${PATH}/${id}/duplicate`, quotationSchema);
      open(copy.id);
      toast(text.duplicated);
    });

  const paper = <Paper quotation={quotation} values={values} />;
  return (
    <>
      <BackButton onClick={() => open(null)} />
      <PageHeader
        title={reference}
        {...(revisionOf ? { description: text.basedOn(revisionOf.reference) } : {})}
        actions={
          <>
            {!hasRoom && (
              <Button onClick={() => setPaperOpen(true)}>
                <Eye aria-hidden />
                {text.preview}
              </Button>
            )}
            <Button disabled={isBusy} onClick={() => void duplicate()}>
              <Copy aria-hidden />
              {text.duplicate}
            </Button>
            {isDraft ? (
              <ConfirmDialog
                trigger={
                  <Button variant="primary" disabled={form.isDirty}>
                    <Stamp aria-hidden />
                    {text.issue}
                  </Button>
                }
                title={text.issueTitle}
                description={text.issueBody}
                confirmLabel={text.issue}
                failedMessage={errorText.failed}
                onConfirm={() =>
                  run(async () => {
                    await send('POST', `${PATH}/${id}/issue`, quotationSchema, {
                      seenAt: quotation.updatedAt,
                    });
                    toast(text.issued);
                  })
                }
              />
            ) : (
              <>
                <Button loading={isBusy} onClick={() => void download()}>
                  <Download aria-hidden />
                  {text.pdf}
                </Button>
                {(status === 'issued' || status === 'sent') && (
                  <EmailDialog
                    title={text.sendTitle(reference)}
                    owner={{ type: 'quotations', id }}
                    path={`${PATH}/${id}/email`}
                    to={String(quotation.values.customerEmail ?? '')}
                    trigger={
                      <Button variant="primary">
                        <Mail aria-hidden />
                        {text.sendByEmail}
                      </Button>
                    }
                  />
                )}
              </>
            )}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Badge status={QUOTATION_TONES[status]}>{text.quotationStatuses[status]}</Badge>
        <p className="text-[19px] font-semibold">
          {text.total}:{' '}
          <bdi>
            {total === null
              ? '-'
              : formatMoney(total, (isDraft ? values : quotation.values).currency)}
          </bdi>
        </p>
        {isDraft && form.isDirty && <p className="text-muted-foreground">{text.saveFirst}</p>}
      </div>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          {isDraft ? (
            <form
              noValidate
              onSubmit={(event) => void form.submit(event)}
              className="flex flex-col gap-5"
            >
              <FormFields isSaving={form.isSaving}>
                <Panel title={text.customerData}>
                  <Columns>
                    <TextField
                      required
                      form={form}
                      name="customerCompany"
                      label={text.customerCompany}
                    />
                    <TextField form={form} name="customerContact" label={text.customerContact} />
                    <TextField form={form} name="customerPhone" label={text.phone} type="tel" />
                    <TextField form={form} name="customerEmail" label={text.email} type="email" />
                    <Field label={text.documentLanguage}>
                      {(control) => (
                        <Select
                          {...control}
                          value={values.language}
                          onValueChange={(value) =>
                            form.set('language', value === 'en' ? 'en' : 'ar')
                          }
                          options={(['ar', 'en'] as const).map((value) => ({
                            value,
                            label: text.languages[value],
                          }))}
                        />
                      )}
                    </Field>
                    <TextField form={form} name="validUntil" label={text.validUntil} type="date" />
                    <TextField form={form} name="leadTime" label={text.leadTime} />
                    <TextField form={form} name="customerAddress" label={text.customerAddress} />
                  </Columns>
                </Panel>
                <Panel title={text.items}>
                  <ItemFields form={form} />
                </Panel>
                <Panel title={text.terms}>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={text.currency}>
                      {(control) => (
                        <Select
                          {...control}
                          value={values.currency}
                          onValueChange={(value) =>
                            form.set(
                              'currency',
                              QUOTE_CURRENCIES.find((known) => known === value) ?? 'EGP',
                            )
                          }
                          options={QUOTE_CURRENCIES.map((value) => ({ value, label: value }))}
                        />
                      )}
                    </Field>
                    <TextField form={form} name="discount" label={text.discount} type="decimal" />
                    <TextField form={form} name="tax" label={text.tax} type="decimal" />
                  </div>
                  <TextField form={form} name="paymentTerms" label={text.paymentTerms} rows={3} />
                  <TextField form={form} name="conditions" label={text.conditions} rows={4} />
                </Panel>
              </FormFields>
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
                      await send('DELETE', `${PATH}/${id}`, noAnswer);
                      form.release();
                      open(null);
                      toast(text.removed);
                    })
                  }
                />
              </FormEnd>
            </form>
          ) : (
            NEXT_QUOTATION_STATUSES[status].length > 0 && (
              <Panel title={text.status}>
                <NextStatus quotation={quotation} onDone={refresh} />
              </Panel>
            )
          )}
          {!isDraft && <EmailLog type="quotations" id={id} />}
          <Panel title={text.history}>
            <Timeline
              entries={quotation.history.map((entry) => ({
                id: entry.id,
                what: entry.from
                  ? text.changed(
                      text.quotationStatuses[entry.from],
                      text.quotationStatuses[entry.to],
                    )
                  : text.created,
                who: entry.actorName,
                note: entry.note,
                createdAt: entry.createdAt,
              }))}
            />
          </Panel>
        </div>
        {hasRoom ? (
          <Card className="sticky top-23 flex h-[calc(100dvh-112px)] min-h-120 flex-col p-4">
            {paper}
          </Card>
        ) : (
          <Dialog
            size="large"
            title={text.preview}
            open={isPaperOpen}
            onOpenChange={() => setPaperOpen(false)}
          >
            <div className="h-[70dvh]">{isPaperOpen && paper}</div>
          </Dialog>
        )}
      </div>
    </>
  );
}

export function QuotationsScreen() {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const [id, open] = useOpened();
  const client = useQueryClient();
  const [isBusy, setBusy] = useState(false);
  const quotation = useQuery({
    queryKey: [PATH, 'one', id],
    queryFn: ({ signal }) => api(`${PATH}/${id}`, quotationSchema, { signal }),
    enabled: id !== null,
  });
  async function add() {
    setBusy(true);
    try {
      open((await send('POST', PATH, quotationSchema)).id);
    } catch {
      toast.error(errorText.notSaved);
    } finally {
      setBusy(false);
      void refreshAll(client);
    }
  }
  if (id && quotation.data) return <Editor key={id} quotation={quotation.data} open={open} />;
  return (
    <>
      <PageHeader
        title={text.quotations}
        description={text.quotationsBody}
        actions={
          <Button variant="primary" loading={isBusy} onClick={() => void add()}>
            <Plus aria-hidden />
            {text.newQuotation}
          </Button>
        }
      />
      {id ? (
        <>
          <BackButton onClick={() => open(null)} />
          <Card>
            {quotation.isError ? (
              <ErrorState title={errorText.failed} onRetry={() => void quotation.refetch()} />
            ) : (
              <LoadingRows />
            )}
          </Card>
        </>
      ) : (
        <EntryList
          path={PATH}
          schema={quotationPageSchema}
          rowsOf={({ quotations }) => quotations}
          totalOf={({ total }) => total}
          pageSize={QUOTATION_PAGE_SIZE}
          statuses={text.quotationStatuses}
          caption={text.quotations}
          empty={text.noQuotations}
          nameOf={({ reference }) => reference}
          onOpen={open}
          columns={[
            {
              id: 'number',
              header: text.number,
              primary: true,
              cell: (row) => <bdi>{row.reference}</bdi>,
            },
            {
              id: 'customer',
              header: text.customer,
              cell: (row) => row.customerCompany || text.unknown,
            },
            {
              id: 'date',
              header: text.date,
              cell: (row) => <bdi>{row.issueDate ?? row.createdAt.slice(0, 10)}</bdi>,
            },
            {
              id: 'status',
              header: text.status,
              cell: (row) => (
                <Badge status={QUOTATION_TONES[row.status]}>
                  {text.quotationStatuses[row.status]}
                </Badge>
              ),
            },
            {
              id: 'total',
              header: text.total,
              numeric: true,
              cell: (row) => <bdi>{formatMoney(row.totalMinor, row.currency)}</bdi>,
            },
          ]}
        />
      )}
    </>
  );
}
