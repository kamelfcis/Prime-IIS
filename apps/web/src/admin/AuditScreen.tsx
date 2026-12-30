import {
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingRows,
  Select,
  type Column,
} from '@prime/design-system';
import {
  AUDIT_ACTIONS,
  auditPageSchema,
  ROLES,
  type AuditAction,
  type AuditEntry,
  type RoleKey,
} from '@prime/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';
import { useText, type Texts } from '../lib/i18n';
import { ERROR_TEXT } from './errors';
import { useFormatTime } from './format';
import { PageHeader } from './PageHeader';
import { useFieldName } from './content/texts';
import { useSession } from './session';

const ar = {
  title: 'سجل العمليات',
  and: '، ',
  body: 'مين عمل إيه وإمتى. ما حدش يقدر يعدّل السجل أو يمسحه.',
  time: 'الوقت',
  who: 'المستخدم',
  action: 'العملية',
  about: 'على',
  details: 'التفاصيل',
  nobody: 'غير معروف',
  filter: 'فلتر العمليات',
  all: 'كل العمليات',
  empty: 'مفيش عمليات من النوع ده',
  more: 'اعرض الأقدم',
  change: (what: string, from: string, to: string) => `${what}: من ${from} إلى ${to}`,
  fields: {
    name: 'الاسم',
    role: 'الدور',
    status: 'الحالة',
    template: 'القالب',
    fields: 'الخانات',
  } as Record<string, string>,
  values: { active: 'نشط', disabled: 'موقوف', draft: 'مخفي', published: 'ظاهر' } as Record<
    string,
    string
  >,
  actions: {
    'auth.login': 'دخول',
    'auth.login_failed': 'محاولة دخول فاشلة',
    'auth.login_limited': 'إيقاف مؤقت بعد محاولات كتير',
    'auth.logout': 'خروج',
    'auth.password_changed': 'تغيير كلمة المرور',
    'user.created': 'إضافة مستخدم',
    'user.updated': 'تعديل مستخدم',
    'user.password_reset': 'كلمة مرور مؤقتة',
    'media.uploaded': 'رفع صورة',
    'media.updated': 'تعديل وصف صورة',
    'media.replaced': 'استبدال صورة',
    'media.deleted': 'مسح صورة',
    'document.opened': 'فتح مستند خاص',
    'template.activated': 'تفعيل قالب',
    'template.restored': 'الرجوع للقالب السابق',
    'website.published': 'نشر الموقع',
    'content.created': 'إضافة محتوى',
    'content.updated': 'تعديل محتوى',
    'content.deleted': 'مسح محتوى',
    'settings.updated': 'تعديل الإعدادات',
    'profile.created': 'نسخة بروفايل جديدة',
    'profile.updated': 'تعديل البروفايل',
    'profile.deleted': 'مسح مسودة بروفايل',
    'profile.approved': 'اعتماد البروفايل',
    'profile.activated': 'تفعيل نسخة بروفايل',
    'profile_request.approved': 'الموافقة على طلب بروفايل',
    'profile_request.rejected': 'رفض طلب بروفايل',
    'profile_request.link': 'لينك بروفايل جديد',
    'email.queued': 'إيميل في انتظار الإرسال',
    'employee.created': 'إضافة موظف',
    'employee.updated': 'تعديل موظف',
    'employee.deleted': 'مسح موظف',
    'inquiry.status': 'حالة طلب',
    'quotation.created': 'عرض سعر جديد',
    'quotation.updated': 'تعديل عرض سعر',
    'quotation.deleted': 'مسح مسودة عرض',
    'quotation.issued': 'إصدار عرض سعر',
    'quotation.status': 'حالة عرض سعر',
  } as Record<AuditAction, string>,
};
export const AUDIT_TEXT: Texts<typeof ar> = {
  ar,
  en: {
    title: 'Audit log',
    and: ', ',
    body: 'Who did what, and when. Nobody can change or delete entries.',
    time: 'Time',
    who: 'User',
    action: 'Action',
    about: 'About',
    details: 'Details',
    nobody: 'Unknown',
    filter: 'Filter actions',
    all: 'All actions',
    empty: 'No actions of this kind',
    more: 'Show older',
    change: (what, from, to) => `${what}: from ${from} to ${to}`,
    fields: {
      name: 'Name',
      role: 'Role',
      status: 'Status',
      template: 'Template',
      fields: 'Fields',
    },
    values: { active: 'Active', disabled: 'Disabled', draft: 'Hidden', published: 'Shown' },
    actions: {
      'auth.login': 'Sign-in',
      'auth.login_failed': 'Failed sign-in',
      'auth.login_limited': 'Paused after many attempts',
      'auth.logout': 'Sign-out',
      'auth.password_changed': 'Password changed',
      'user.created': 'User added',
      'user.updated': 'User changed',
      'user.password_reset': 'Temporary password',
      'media.uploaded': 'Picture uploaded',
      'media.updated': 'Picture description changed',
      'media.replaced': 'Picture replaced',
      'media.deleted': 'Picture deleted',
      'document.opened': 'Private document opened',
      'template.activated': 'Template activated',
      'template.restored': 'Previous template restored',
      'website.published': 'Website published',
      'content.created': 'Content added',
      'content.updated': 'Content changed',
      'content.deleted': 'Content deleted',
      'settings.updated': 'Settings changed',
      'profile.created': 'Profile version created',
      'profile.updated': 'Profile changed',
      'profile.deleted': 'Profile draft deleted',
      'profile.approved': 'Profile approved',
      'profile.activated': 'Profile version activated',
      'profile_request.approved': 'Profile request approved',
      'profile_request.rejected': 'Profile request rejected',
      'profile_request.link': 'New profile link',
      'email.queued': 'Email queued',
      'employee.created': 'Employee added',
      'employee.updated': 'Employee changed',
      'employee.deleted': 'Employee deleted',
      'inquiry.status': 'Request status',
      'quotation.created': 'Quotation created',
      'quotation.updated': 'Quotation changed',
      'quotation.deleted': 'Quotation draft deleted',
      'quotation.issued': 'Quotation issued',
      'quotation.status': 'Quotation status',
    },
  },
};

/** Reads the stored changes. They can be of any shape, so unknown ones are left out. */
function useDescribeChanges() {
  const text = useText(AUDIT_TEXT);
  const fieldName = useFieldName();
  const roleName = useSession().language === 'ar' ? 'nameAr' : 'nameEn';
  const show = (field: string, value: unknown) =>
    (Array.isArray(value) && value.map(fieldName).join(text.and)) ||
    (field === 'role' && ROLES[value as RoleKey]?.[roleName]) ||
    (field === 'template' && String(value).toUpperCase()) ||
    text.values[String(value)] ||
    String(value);
  return (changes: AuditEntry['changes']) =>
    Object.entries(changes ?? {}).flatMap(([field, value]) => {
      const label = text.fields[field];
      if (!label) return [];
      if (value && typeof value === 'object' && 'from' in value && 'to' in value) {
        return [text.change(label, show(field, value.from), show(field, value.to))];
      }
      return [`${label}: ${show(field, value)}`];
    });
}

export function AuditScreen() {
  const text = useText(AUDIT_TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const describe = useDescribeChanges();
  const [action, setAction] = useState('all');
  const log = useInfiniteQuery({
    queryKey: ['audit', action],
    queryFn: ({ pageParam, signal }) => {
      const query = new URLSearchParams({
        ...(action === 'all' ? {} : { action }),
        ...(pageParam ? { before: pageParam } : {}),
      });
      return api(`/v1/audit?${query}`, auditPageSchema, { signal });
    },
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.next,
  });

  const columns: Column<AuditEntry>[] = [
    {
      id: 'action',
      header: text.action,
      primary: true,
      cell: (entry) => text.actions[entry.action as AuditAction] ?? entry.action,
    },
    { id: 'who', header: text.who, cell: (entry) => entry.actorName ?? text.nobody },
    { id: 'about', header: text.about, cell: (entry) => <bdi>{entry.summary}</bdi> },
    {
      id: 'details',
      header: text.details,
      cell: (entry) => describe(entry.changes).map((line) => <div key={line}>{line}</div>),
    },
    { id: 'time', header: text.time, cell: (entry) => formatTime(entry.createdAt) },
  ];

  return (
    <>
      <PageHeader
        title={text.title}
        description={text.body}
        actions={
          <Select
            aria-label={text.filter}
            value={action}
            onValueChange={setAction}
            className="w-64"
            options={[
              { value: 'all', label: text.all },
              ...AUDIT_ACTIONS.map((key) => ({ value: key, label: text.actions[key] })),
            ]}
          />
        }
      />
      <Card>
        {log.data ? (
          <DataTable
            caption={text.title}
            columns={columns}
            rows={log.data.pages.flatMap((page) => page.entries)}
            rowKey={(entry) => entry.id}
            empty={<EmptyState title={text.empty} />}
          />
        ) : log.isError ? (
          <ErrorState title={errorText.failed} onRetry={() => void log.refetch()} />
        ) : (
          <LoadingRows />
        )}
        {log.hasNextPage && (
          <div className="flex justify-center border-t p-4">
            <Button loading={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
              {text.more}
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}
