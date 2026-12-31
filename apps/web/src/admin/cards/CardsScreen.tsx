import {
  Button,
  Card,
  CardBody,
  CardHeader,
  cn,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  Switch,
  toast,
} from '@prime/design-system';
import {
  cardPath,
  employeeSchema,
  employeesSchema,
  quotationPreviewSchema,
  type Employee,
  type EmployeeInput,
} from '@prime/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, downloadFile, noAnswer, send } from '../../lib/api';
import { useText, type Texts } from '../../lib/i18n';
import { refreshAll } from '../../lib/query-client';
import { Columns, FormEnd, FormFields, PairField, PictureField } from '../content/fields';
import { useEntityForm } from '../content/use-form';
import { ERROR_TEXT, formErrors } from '../errors';
import { useSettled } from '../media/use-media';
import { PageHeader } from '../PageHeader';
import { useOpened } from '../sales/parts';
import { useSession } from '../session';
import { Screen } from '../website/PreviewDialog';

const ar = {
  title: 'البيزنس كاردز',
  body: 'سجل لكل موظف. ملف الطباعة 90 × 55 مم بهامش قص 3 مم من كل ناحية، جاهز للمطبعة.',
  add: 'ضيف موظف',
  edit: 'بيانات الموظف',
  empty: 'لسه مفيش موظفين',
  emptyBody: 'ضيف أول موظف عشان تعمل كارت.',
  choose: 'اختار موظف من القائمة',
  list: 'الموظفون',
  name: 'الاسم',
  jobTitle: 'المسمى الوظيفي',
  phone: 'الهاتف',
  whatsapp: 'واتساب',
  email: 'الإيميل',
  photo: 'الصورة',
  photoHint: 'بتظهر في الكارت الرقمي بس.',
  isPublic: 'الكارت الرقمي شغال',
  isPublicHint:
    'الـ QR المطبوع بيفتح الكارت ده. لو قفلته، اللي يمسح الكود هيلاقي إن الكارت مش متاح.',
  openCard: 'افتح الكارت الرقمي',
  qrOpens: 'الـ QR بيفتح',
  preview: 'شكل الكارت',
  pdf: 'ملف المطبعة PDF',
  saved: 'اتحفظ',
  saveFirst: 'احفظ التعديلات الأول.',
  incomplete: 'كمّل المسمى الوظيفي والهاتف والإيميل قبل الطباعة.',
  remove: 'احذف',
  removeTitle: (name: string) => `تحذف ${name}؟`,
  removeBody: 'الكارت الرقمي هيقف، والـ QR على الكروت المطبوعة مش هيفتح حاجة.',
  removed: 'اتحذف',
};
const TEXT: Texts<typeof ar> = {
  ar,
  en: {
    title: 'Business cards',
    body: 'One entry per employee. The print file is 90 × 55 mm with 3 mm bleed on every side.',
    add: 'Add employee',
    edit: 'Employee details',
    empty: 'No employees yet',
    emptyBody: 'Add the first employee to make a card.',
    choose: 'Choose an employee from the list',
    list: 'Employees',
    name: 'Name',
    jobTitle: 'Job title',
    phone: 'Phone',
    whatsapp: 'WhatsApp',
    email: 'Email',
    photo: 'Photo',
    photoHint: 'Only the digital card shows it.',
    isPublic: 'The digital card is on',
    isPublicHint:
      'The printed QR code opens this card. When it is off, people who scan the code are told that the card is not available.',
    openCard: 'Open digital card',
    qrOpens: 'The QR code opens',
    preview: 'The card',
    pdf: 'Print file as PDF',
    saved: 'Saved',
    saveFirst: 'Save your changes first.',
    incomplete: 'Complete job title, phone and email before printing.',
    remove: 'Delete',
    removeTitle: (name) => `Delete ${name}?`,
    removeBody:
      'The digital card stops working, and the QR code on printed cards opens nothing any more.',
    removed: 'Deleted',
  },
};
const PATH = '/v1/employees';
const NEW = 'new';
const BLANK: EmployeeInput = {
  nameAr: '',
  nameEn: '',
  titleAr: '',
  titleEn: '',
  phone: null,
  whatsapp: null,
  email: null,
  mediaId: null,
  isPublic: false,
};

/** Both sides and the front, drawn by the server like the print file. */
function Paper({ employee, values }: { employee: Employee; values: EmployeeInput }) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const typed = useSettled(JSON.stringify(values));
  const paper = useQuery({
    queryKey: [PATH, 'paper', employee.id, employee.qrTarget, typed],
    queryFn: () =>
      send(
        'POST',
        `${PATH}/${employee.id}/preview`,
        quotationPreviewSchema,
        JSON.parse(typed) as object,
      ),
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 60_000,
  });
  return (
    <Card>
      <CardHeader title={text.preview} />
      <CardBody className="flex flex-col gap-4">
        {paper.data ? (
          <div className="flex h-190 max-sm:h-140">
            <Screen document={paper.data.html} title={text.preview} width={411} />
          </div>
        ) : paper.isError ? (
          <ErrorState title={errorText.failed} onRetry={() => void paper.refetch()} />
        ) : (
          <LoadingRows />
        )}
        <p className="text-small text-muted-foreground">
          {text.qrOpens}: <bdi className="wrap-anywhere">{employee.qrTarget}</bdi>
        </p>
      </CardBody>
    </Card>
  );
}

function Editor({
  employee,
  open,
}: {
  employee: Employee | null;
  open: (id: string | null) => void;
}) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  const [isBusy, setBusy] = useState(false);
  const form = useEntityForm<EmployeeInput>(
    employee ?? { values: BLANK, updatedAt: '1970-01-01T00:00:00.000Z' },
    async (values, seenAt) => {
      try {
        if (employee) {
          return await send('PUT', `${PATH}/${employee.id}`, employeeSchema, {
            ...values,
            seenAt,
          });
        }
        const created = await send('POST', PATH, employeeSchema, values);
        await refreshAll(client);
        // After the form knows that everything is saved
        setTimeout(() => open(created.id));
        return created;
      } finally {
        if (employee) await refreshAll(client);
      }
    },
    text.saved,
  );
  const { values, errors, set } = form;
  const isComplete = [values.titleAr, values.titleEn, values.phone, values.email].every(Boolean);

  async function print() {
    if (!employee || isBusy) return;
    setBusy(true);
    try {
      await downloadFile(`${PATH}/${employee.id}/pdf`, `PRIME-IIS-card-${employee.slug}.pdf`);
    } catch (error) {
      toast.error(formErrors(error, errorText).form ?? errorText.failed);
    } finally {
      setBusy(false);
    }
  }
  const contact = (name: 'phone' | 'whatsapp' | 'email', type: 'tel' | 'email') => (
    <Field label={text[name]} error={errors[name]}>
      {(control) => (
        <Input
          {...control}
          type={type}
          value={values[name] ?? ''}
          onChange={(event) => set(name, event.target.value || null)}
        />
      )}
    </Field>
  );
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <Card>
        <CardHeader
          title={employee ? text.edit : text.add}
          actions={
            employee && (
              <ConfirmDialog
                trigger={
                  <Button variant="destructive-ghost">
                    <Trash2 aria-hidden />
                    {text.remove}
                  </Button>
                }
                title={text.removeTitle(employee.values.nameEn)}
                description={text.removeBody}
                confirmLabel={text.remove}
                failedMessage={errorText.failed}
                onConfirm={async () => {
                  await send('DELETE', `${PATH}/${employee.id}`, noAnswer);
                  form.release();
                  open(null);
                  toast(text.removed);
                  void refreshAll(client);
                }}
              />
            )
          }
        />
        <CardBody>
          <form
            noValidate
            onSubmit={(event) => void form.submit(event)}
            className="flex flex-col gap-5"
          >
            <FormFields isSaving={form.isSaving}>
              <PairField
                required
                label={text.name}
                value={{ ar: values.nameAr, en: values.nameEn }}
                onChange={(pair) => {
                  set('nameAr', pair.ar);
                  set('nameEn', pair.en);
                }}
                errors={errors}
                path={(language) => (language === 'ar' ? 'nameAr' : 'nameEn')}
              />
              <PairField
                label={text.jobTitle}
                value={{ ar: values.titleAr, en: values.titleEn }}
                onChange={(pair) => {
                  set('titleAr', pair.ar);
                  set('titleEn', pair.en);
                }}
                errors={errors}
                path={(language) => (language === 'ar' ? 'titleAr' : 'titleEn')}
              />
              <Columns>
                {contact('phone', 'tel')}
                {contact('whatsapp', 'tel')}
                {contact('email', 'email')}
              </Columns>
              <PictureField
                label={text.photo}
                hint={text.photoHint}
                stored={employee?.photo ?? null}
                value={values.mediaId}
                onChange={(id) => set('mediaId', id)}
                folder="employees"
                error={errors.mediaId}
              />
              <div className="flex items-start justify-between gap-4 border-t pt-5">
                <div>
                  <p className="font-semibold">{text.isPublic}</p>
                  <p className="text-small text-muted-foreground">{text.isPublicHint}</p>
                </div>
                <Switch
                  aria-label={text.isPublic}
                  checked={values.isPublic}
                  onCheckedChange={(isPublic) => set('isPublic', isPublic)}
                />
              </div>
            </FormFields>
            <FormEnd form={form}>
              {employee && (
                <>
                  <Button
                    loading={isBusy}
                    disabled={form.isDirty || !isComplete}
                    onClick={() => void print()}
                  >
                    <Download aria-hidden />
                    {text.pdf}
                  </Button>
                  {employee.values.isPublic && (
                    <Button asChild variant="ghost">
                      <a href={cardPath(employee.slug)} target="_blank" rel="noreferrer">
                        <ExternalLink aria-hidden />
                        {text.openCard}
                      </a>
                    </Button>
                  )}
                </>
              )}
            </FormEnd>
            {employee && (form.isDirty || !isComplete) && (
              <p className="text-small text-muted-foreground">
                {isComplete ? text.saveFirst : text.incomplete}
              </p>
            )}
          </form>
        </CardBody>
      </Card>
      {employee && <Paper employee={employee} values={values} />}
    </div>
  );
}

export function CardsScreen() {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const { language } = useSession();
  const [id, open] = useOpened();
  const list = useQuery({
    queryKey: [PATH],
    queryFn: ({ signal }) => api(PATH, employeesSchema, { signal }),
  });
  const employees = list.data?.employees ?? [];
  const selected = employees.find((employee) => employee.id === id) ?? null;
  return (
    <>
      <PageHeader
        title={text.title}
        description={text.body}
        actions={
          <Button variant="primary" disabled={id === NEW} onClick={() => open(NEW)}>
            <Plus aria-hidden />
            {text.add}
          </Button>
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1fr_2fr]">
        <Card>
          {list.isError && !list.data ? (
            <ErrorState title={errorText.failed} onRetry={() => void list.refetch()} />
          ) : !list.data ? (
            <LoadingRows />
          ) : employees.length === 0 ? (
            <EmptyState title={text.empty} body={text.emptyBody} />
          ) : (
            <ul aria-label={text.list}>
              {employees.map((employee) => {
                const { values, photo } = employee;
                return (
                  <li key={employee.id} className="border-b last:border-b-0">
                    <button
                      type="button"
                      aria-current={employee.id === id}
                      onClick={() => open(employee.id)}
                      className={cn(
                        'flex min-h-16 w-full items-center gap-3 px-4 py-2 text-start -outline-offset-2 hover:bg-row-hover',
                        employee.id === id &&
                          'bg-row-hover outline-2 -outline-offset-2 outline-foreground',
                      )}
                    >
                      <span className="size-11 shrink-0 overflow-hidden rounded-full bg-muted">
                        {photo && (
                          <img src={photo.thumbnailUrl} alt="" className="size-full object-cover" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-semibold wrap-anywhere">
                          {language === 'ar' ? values.nameAr : values.nameEn}
                        </span>
                        <span className="block truncate text-small text-muted-foreground">
                          {language === 'ar' ? values.titleAr : values.titleEn}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        {id === NEW || selected ? (
          <Editor key={id} employee={selected} open={open} />
        ) : (
          employees.length > 0 && (
            <Card>
              <CardBody>
                <p className="text-muted-foreground">{text.choose}</p>
              </CardBody>
            </Card>
          )
        )}
      </div>
    </>
  );
}
