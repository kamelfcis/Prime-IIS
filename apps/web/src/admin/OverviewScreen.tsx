import { Card, CardHeader, EmptyState, ErrorState, LoadingRows } from '@prime/design-system';
import { overviewSchema, type AuditAction, type Overview, type Permission } from '@prime/shared';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Images, LayoutTemplate, PanelsTopLeft, Wrench } from 'lucide-react';
import { Link } from 'react-router';
import { api } from '../lib/api';
import { useText, type Texts } from '../lib/i18n';
import { AUDIT_TEXT } from './AuditScreen';
import { PublishBar } from './content/PublishBar';
import { CONTENT_TEXT } from './content/texts';
import { ERROR_TEXT } from './errors';
import { formatBytes, useFormatTime } from './format';
import { PageHeader } from './PageHeader';
import { useSession } from './session';

const ar = {
  title: 'الرئيسية',
  body: 'أرقام فعلية من قاعدة البيانات، واختصارات لأكتر حاجات بتعدلها.',
  numbers: 'أرقام',
  requests: 'طلبات جديدة',
  profileRequests: 'طلبات بروفايل مستنية',
  quotations: 'عروض مستنية رد',
  services: 'خدمات ظاهرة',
  categories: 'فئات ظاهرة',
  pictures: 'صور في المكتبة',
  template: 'قالب الموقع',
  of: (total: number) => `من ${total}`,
  accepted: (count: number) => `${count} مقبولة`,
  activity: 'آخر العمليات',
  showAll: 'اعرض الكل',
  noActivity: 'لسه مفيش عمليات',
  shortcuts: 'عدّل حاجة',
  system: 'النظام',
  links: {
    services: ['ضيف خدمة أو اخفيها', 'بتظهر على الموقع بعد النشر'],
    content: ['عدّل نصوص الموقع', 'العناوين والأقسام باللغتين'],
    media: ['غيّر صورة', 'بتتغير في كل مكان مستخدمة فيه'],
    templates: ['بدّل قالب الموقع', 'مع معاينة قبل التفعيل'],
  } as Record<string, [string, string]>,
};
const TEXT: Texts<typeof ar> = {
  ar,
  en: {
    title: 'Overview',
    body: 'Real numbers from the database, and short ways to what you edit most.',
    numbers: 'Numbers',
    requests: 'New requests',
    profileRequests: 'Profile requests waiting',
    quotations: 'Quotations waiting for an answer',
    services: 'Services shown',
    categories: 'Categories shown',
    pictures: 'Pictures in the library',
    template: 'Website template',
    of: (total) => `of ${total}`,
    accepted: (count) => `${count} accepted`,
    activity: 'Recent activity',
    showAll: 'Show all',
    noActivity: 'No activity yet',
    shortcuts: 'Edit something',
    system: 'System',
    links: {
      services: ['Add or hide a service', 'Visitors see it after publishing'],
      content: ['Edit the website texts', 'Headlines and sections in both languages'],
      media: ['Change a picture', 'It changes everywhere it is used'],
      templates: ['Switch the website template', 'With a preview before'],
    },
  },
};
const LINKS = [
  { path: 'services', icon: Wrench, permission: 'content.edit' },
  { path: 'content', icon: PanelsTopLeft, permission: 'content.edit' },
  { path: 'media', icon: Images, permission: 'media.manage' },
  { path: 'templates', icon: LayoutTemplate, permission: 'content.publish' },
] as const satisfies { path: string; icon: unknown; permission: Permission }[];

function Numbers({ data }: { data: Overview }) {
  const text = useText(TEXT);
  const { templates } = useText(CONTENT_TEXT);
  const { requests, profileRequests, quotations, services, categories, pictures, website } = data;
  const all = [
    requests && {
      label: text.requests,
      value: requests.new,
      note: text.of(requests.total),
      to: 'requests',
    },
    profileRequests && {
      label: text.profileRequests,
      value: profileRequests.pending,
      to: 'profile-requests',
    },
    quotations && {
      label: text.quotations,
      value: quotations.open,
      note: text.accepted(quotations.accepted),
      to: 'quotations',
    },
    services && {
      label: text.services,
      value: services.published,
      note: text.of(services.total),
      to: 'services',
    },
    categories && {
      label: text.categories,
      value: categories.published,
      note: text.of(categories.total),
      to: 'products',
    },
    pictures && {
      label: text.pictures,
      value: pictures.total,
      note: formatBytes(pictures.bytes),
      to: 'media',
    },
    website && {
      label: text.template,
      value: website.active.toUpperCase(),
      note: templates[website.active],
      to: 'templates',
    },
  ].filter((item) => item !== null);
  if (!all.length) return null;
  return (
    <ul
      aria-label={text.numbers}
      className="on-dark grid grid-cols-[repeat(auto-fit,minmax(min(150px,50%),1fr))] overflow-hidden rounded-md bg-navy-900 text-white"
    >
      {all.map(({ label, value, note, to }) => (
        <li key={label} className="flex border-e border-b border-navy-700">
          <Link
            to={`/admin/${to}`}
            className="flex w-full flex-col gap-1 p-5 -outline-offset-2 hover:bg-navy-800"
          >
            <span className="font-display text-[34px] leading-none font-semibold tabular-nums">
              {value}
            </span>
            <span className="text-small text-navy-100">{label}</span>
            {note && <span className="text-caption text-navy-300">{note}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Activity({ entries }: { entries: NonNullable<Overview['activity']> }) {
  const text = useText(TEXT);
  const { actions } = useText(AUDIT_TEXT);
  const { sections } = useText(CONTENT_TEXT);
  const formatTime = useFormatTime();
  return (
    <Card>
      <CardHeader
        title={text.activity}
        actions={
          <Link
            to="/admin/audit"
            className="inline-flex min-h-(--touch) items-center text-small font-semibold underline-offset-4 hover:underline"
          >
            {text.showAll}
          </Link>
        }
      />
      {entries.length === 0 && <EmptyState title={text.noActivity} />}
      <ul>
        {entries.map(({ id, action, actorName, summary, createdAt }) => (
          <li
            key={id}
            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b px-5 py-3 last:border-b-0"
          >
            <span className="min-w-0 wrap-anywhere">
              <span className="font-semibold">{actions[action as AuditAction] ?? action}</span>{' '}
              <bdi className="text-muted-foreground">
                {sections[summary as keyof typeof sections] ?? summary}
              </bdi>
            </span>
            <span className="text-caption text-muted-foreground">
              <bdi>{actorName ?? text.system}</bdi> · <bdi>{formatTime(createdAt)}</bdi>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Shortcuts() {
  const text = useText(TEXT);
  const { permissions } = useSession();
  const links = LINKS.filter(({ permission }) => permissions.includes(permission));
  if (!links.length) return null;
  return (
    <Card>
      <CardHeader title={text.shortcuts} />
      <ul>
        {links.map(({ path, icon: Icon }) => {
          const [title, body] = text.links[path] ?? [path, ''];
          return (
            <li key={path} className="border-b last:border-b-0">
              <Link
                to={`/admin/${path}`}
                className="flex items-center gap-4 px-5 py-3.5 -outline-offset-2 hover:bg-row-hover"
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span className="flex-1">
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-small text-muted-foreground">{body}</span>
                </span>
                <ChevronLeft aria-hidden className="size-5 ltr:-scale-x-100" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function OverviewScreen() {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const overview = useQuery({
    queryKey: ['overview'],
    queryFn: ({ signal }) => api('/v1/overview', overviewSchema, { signal }),
  });
  return (
    <>
      <PageHeader title={text.title} description={text.body} />
      <PublishBar />
      {overview.data ? (
        <>
          <Numbers data={overview.data} />
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[3fr_2fr]">
            {overview.data.activity && <Activity entries={overview.data.activity} />}
            <Shortcuts />
          </div>
        </>
      ) : (
        <Card>
          {overview.isError ? (
            <ErrorState title={errorText.unreachable} onRetry={() => void overview.refetch()} />
          ) : (
            <LoadingRows />
          )}
        </Card>
      )}
    </>
  );
}
