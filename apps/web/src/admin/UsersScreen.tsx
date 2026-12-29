import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  ErrorState,
  Field,
  Input,
  LoadingRows,
  Select,
  toast,
  type Column,
} from '@prime/design-system';
import {
  ROLE_KEYS,
  ROLES,
  temporaryPasswordSchema,
  userSchema,
  usersSchema,
  type RoleKey,
  type TemporaryPassword,
  type User,
  type UserChanges,
} from '@prime/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Pencil, Plus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { api, send } from '../lib/api';
import { useText, type Texts } from '../lib/i18n';
import { ME_KEY } from '../lib/query-client';
import { ERROR_TEXT, formErrors } from './errors';
import { useFormatTime } from './format';
import { PageHeader } from './PageHeader';
import { useSession } from './session';

const ar = {
  title: 'المستخدمون',
  body: 'كل واحد بحسابه، ودوره بيحدد اللي يقدر يعمله.',
  add: 'أضف مستخدم',
  create: 'أنشئ الحساب',
  edit: (name: string) => `عدّل ${name}`,
  save: 'احفظ',
  saved: 'اتحفظ',
  name: 'الاسم',
  email: 'الإيميل',
  role: 'الدور',
  status: 'الحالة',
  lastLogin: 'آخر دخول',
  never: 'لسه ما دخلش',
  active: 'نشط',
  waiting: 'مستني أول دخول',
  disabled: 'موقوف',
  actions: 'إجراءات',
  nameTooShort: 'اكتب الاسم.',
  yourself: 'ما ينفعش تغيّر دورك أو توقف حسابك بنفسك.',
  access: 'الدخول للحساب',
  reset: 'كلمة مرور مؤقتة',
  resetTitle: 'تعمل كلمة مرور مؤقتة؟',
  resetBody: (name: string) => `${name} هيخرج من كل الأجهزة، والكلمة القديمة هتقف.`,
  resetConfirm: 'اعمل كلمة مؤقتة',
  disable: 'أوقف الحساب',
  disableTitle: 'توقف الحساب؟',
  disableBody: (name: string) => `${name} هيخرج فورًا ومش هيقدر يدخل. تقدر ترجّع الحساب بعدين.`,
  enable: 'رجّع الحساب',
  issuedTitle: 'كلمة المرور المؤقتة',
  issuedBody: (name: string) =>
    `ابعتها لـ ${name} بطريقة آمنة. مش هتظهر تاني، وأول دخول هيطلب كلمة جديدة.`,
  copy: 'انسخ',
  copied: 'اتنسخت',
  done: 'تمام',
};
const TEXT: Texts<typeof ar> = {
  ar,
  en: {
    title: 'Users',
    body: 'Everyone has their own account. The role decides what they can do.',
    add: 'Add user',
    create: 'Create account',
    edit: (name) => `Edit ${name}`,
    save: 'Save',
    saved: 'Saved',
    name: 'Name',
    email: 'Email',
    role: 'Role',
    status: 'Status',
    lastLogin: 'Last sign-in',
    never: 'Not yet',
    active: 'Active',
    waiting: 'Waiting for first sign-in',
    disabled: 'Disabled',
    actions: 'Actions',
    nameTooShort: 'Enter the name.',
    yourself: 'You cannot change your own role or disable your own account.',
    access: 'Access',
    reset: 'Temporary password',
    resetTitle: 'Make a temporary password?',
    resetBody: (name) => `${name} is signed out everywhere and the old password stops working.`,
    resetConfirm: 'Make temporary password',
    disable: 'Disable account',
    disableTitle: 'Disable this account?',
    disableBody: (name) =>
      `${name} is signed out at once and cannot sign in. You can enable the account again later.`,
    enable: 'Enable account',
    issuedTitle: 'Temporary password',
    issuedBody: (name) =>
      `Send it to ${name} in a safe way. It is not shown again, and the first sign-in asks for a new one.`,
    copy: 'Copy',
    copied: 'Copied',
    done: 'Done',
  },
};
const USERS_KEY = ['users'];

function useRoleOptions(): { value: RoleKey; label: string }[] {
  const name = useSession().language === 'ar' ? 'nameAr' : 'nameEn';
  return ROLE_KEYS.map((key) => ({ value: key, label: ROLES[key][name] }));
}

function FormMessage({ children }: { children: string | null }) {
  return (
    children && (
      <p role="alert" className="text-small font-medium text-destructive">
        {children}
      </p>
    )
  );
}

function CreateUserForm({
  id,
  onCreated,
}: {
  id: string;
  onCreated: (r: TemporaryPassword) => void;
}) {
  const text = useText(TEXT);
  const client = useQueryClient();
  const roles = useRoleOptions();
  const create = useMutation({
    mutationFn: (body: unknown) => send('POST', '/v1/users', temporaryPasswordSchema, body),
    onSuccess: async (result) => {
      onCreated(result);
      await client.invalidateQueries({ queryKey: USERS_KEY });
    },
  });
  const errors = formErrors(create.error, useText(ERROR_TEXT));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // A second click while it works would create nothing useful
    if (!create.isPending) create.mutate(Object.fromEntries(new FormData(event.currentTarget)));
  }
  return (
    <form id={id} noValidate onSubmit={submit} className="flex flex-col gap-5">
      <Field label={text.name} error={errors.fields.name && text.nameTooShort} required>
        {(control) => <Input {...control} name="name" maxLength={80} autoComplete="off" />}
      </Field>
      <Field label={text.email} error={errors.fields.email} required>
        {(control) => <Input {...control} type="email" name="email" autoComplete="off" />}
      </Field>
      <Field label={text.role}>
        {(control) => <Select {...control} name="role" options={roles} defaultValue="sales" />}
      </Field>
      <FormMessage>{errors.form}</FormMessage>
    </form>
  );
}

function EditUserForm({
  user,
  onDone,
  onIssued,
}: {
  user: User;
  onDone: () => void;
  onIssued: (result: TemporaryPassword) => void;
}) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const client = useQueryClient();
  const roles = useRoleOptions();
  const isSelf = useSession().id === user.id;
  const reload = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: USERS_KEY }),
      // The own name is also in the top bar
      ...(isSelf ? [client.invalidateQueries({ queryKey: ME_KEY })] : []),
    ]);
  const update = useMutation({
    mutationFn: (changes: UserChanges) =>
      send('PATCH', `/v1/users/${user.id}`, userSchema, changes),
    onSuccess: async () => {
      await reload();
      toast(text.saved);
      onDone();
    },
  });
  const errors = formErrors(update.error, errorText);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const role = ROLE_KEYS.find((key) => key === form.get('role'));
    update.mutate({ name: String(form.get('name')), ...(role ? { role } : {}) });
  }

  return (
    <>
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Field label={text.name} error={errors.fields.name && text.nameTooShort} required>
          {(control) => <Input {...control} name="name" defaultValue={user.name} maxLength={80} />}
        </Field>
        <Field label={text.role} {...(isSelf ? { hint: text.yourself } : {})}>
          {(control) => (
            <Select
              {...control}
              name="role"
              options={roles}
              defaultValue={user.role}
              disabled={isSelf}
            />
          )}
        </Field>
        <FormMessage>{errors.form}</FormMessage>
        <Button type="submit" variant="primary" loading={update.isPending} className="self-start">
          {text.save}
        </Button>
      </form>
      {!isSelf && (
        <section className="mt-6 border-t pt-5">
          <h3 className="mb-3 font-semibold">{text.access}</h3>
          <div className="flex flex-wrap gap-3">
            <ConfirmDialog
              trigger={<Button>{text.reset}</Button>}
              title={text.resetTitle}
              description={text.resetBody(user.name)}
              confirmLabel={text.resetConfirm}
              failedMessage={errorText.failed}
              destructive={false}
              onConfirm={async () => {
                onIssued(
                  await send('POST', `/v1/users/${user.id}/password`, temporaryPasswordSchema),
                );
                await reload();
              }}
            />
            {user.status === 'active' ? (
              <ConfirmDialog
                trigger={<Button variant="destructive-ghost">{text.disable}</Button>}
                title={text.disableTitle}
                description={text.disableBody(user.name)}
                confirmLabel={text.disable}
                failedMessage={errorText.failed}
                onConfirm={async () => {
                  await update.mutateAsync({ status: 'disabled' });
                }}
              />
            ) : (
              <Button
                loading={update.isPending}
                onClick={() => update.mutate({ status: 'active' })}
              >
                {text.enable}
              </Button>
            )}
          </div>
        </section>
      )}
    </>
  );
}

function IssuedPassword({ password }: { password: string }) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      toast(text.copied);
    } catch {
      toast.error(errorText.failed);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted p-3 ps-4">
      <code dir="ltr" className="text-lead font-semibold select-all">
        {password}
      </code>
      <Button onClick={() => void copy()}>
        <Copy aria-hidden />
        {text.copy}
      </Button>
    </div>
  );
}

export function UsersScreen() {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const roles = useRoleOptions();
  const formatTime = useFormatTime();
  const createFormId = useId();
  const [dialog, setDialog] = useState<'create' | User | TemporaryPassword | null>(null);
  const users = useQuery({
    queryKey: USERS_KEY,
    queryFn: ({ signal }) => api('/v1/users', usersSchema, { signal }),
  });
  const close = () => setDialog(null);
  const issued = dialog && dialog !== 'create' && 'temporaryPassword' in dialog ? dialog : null;
  const edited = dialog && dialog !== 'create' && 'id' in dialog ? dialog : null;

  const columns: Column<User>[] = [
    { id: 'name', header: text.name, primary: true, cell: (user) => user.name },
    { id: 'email', header: text.email, cell: (user) => <bdi>{user.email}</bdi> },
    {
      id: 'role',
      header: text.role,
      cell: (user) => roles.find(({ value }) => value === user.role)?.label,
    },
    {
      id: 'status',
      header: text.status,
      cell: (user) =>
        user.status === 'disabled' ? (
          <Badge status="no">{text.disabled}</Badge>
        ) : user.mustChangePassword ? (
          <Badge status="wait">{text.waiting}</Badge>
        ) : (
          <Badge status="ok">{text.active}</Badge>
        ),
    },
    {
      id: 'lastLogin',
      header: text.lastLogin,
      cell: (user) => (user.lastLoginAt ? formatTime(user.lastLoginAt) : text.never),
    },
  ];

  return (
    <>
      <PageHeader
        title={text.title}
        description={text.body}
        actions={
          <Button variant="primary" onClick={() => setDialog('create')}>
            <Plus aria-hidden />
            {text.add}
          </Button>
        }
      />
      <Card>
        {users.data ? (
          <DataTable
            caption={text.title}
            columns={columns}
            rows={users.data.users}
            rowKey={(user) => user.id}
            actionsLabel={text.actions}
            actions={(user) => (
              <Button
                variant="ghost"
                size="icon"
                aria-label={text.edit(user.name)}
                onClick={() => setDialog(user)}
              >
                <Pencil aria-hidden />
              </Button>
            )}
            empty={null}
          />
        ) : users.isError ? (
          <ErrorState title={errorText.failed} onRetry={() => void users.refetch()} />
        ) : (
          <LoadingRows />
        )}
      </Card>

      <Dialog
        title={text.add}
        open={dialog === 'create'}
        onOpenChange={close}
        footer={
          <Button type="submit" form={createFormId} variant="primary">
            {text.create}
          </Button>
        }
      >
        <CreateUserForm id={createFormId} onCreated={setDialog} />
      </Dialog>
      <Dialog title={edited ? text.edit(edited.name) : ''} open={!!edited} onOpenChange={close}>
        {edited && <EditUserForm user={edited} onDone={close} onIssued={setDialog} />}
      </Dialog>
      <Dialog
        title={text.issuedTitle}
        description={text.issuedBody(issued?.user.name ?? '')}
        open={!!issued}
        onOpenChange={close}
        footer={
          <Button variant="primary" onClick={close}>
            {text.done}
          </Button>
        }
      >
        {issued && <IssuedPassword password={issued.temporaryPassword} />}
      </Dialog>
    </>
  );
}
