import { Badge, Button, Card, CardBody, CardHeader } from '@prime/design-system';
import { healthSchema } from '@prime/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useText, type Texts } from '../lib/i18n';
import { PageHeader } from './PageHeader';
import { ADMIN_TEXT } from './texts';

const TEXT: Texts<{ title: string; body: string; retry: string; up: string; down: string }> = {
  ar: {
    title: 'الرئيسية',
    body: 'الأرقام والطلبات بتظهر هنا في المرحلة 08، من قاعدة البيانات الفعلية.',
    retry: 'أعد المحاولة',
    up: 'يعمل',
    down: 'متوقف',
  },
  en: {
    title: 'Overview',
    body: 'Numbers and requests appear here in Phase 08, from the real database.',
    retry: 'Try again',
    up: 'Running',
    down: 'Down',
  },
};

export function OverviewScreen() {
  const text = useText(TEXT);
  const admin = useText(ADMIN_TEXT);
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api('/health', healthSchema, { signal }),
    retry: false,
  });
  return (
    <>
      <PageHeader title={text.title} description={text.body} />
      <Card>
        <CardHeader
          title={admin.status}
          actions={
            !health.isPending && (
              <Badge status={health.isSuccess ? 'ok' : 'no'}>
                {health.isSuccess ? text.up : text.down}
              </Badge>
            )
          }
        />
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <p role="status">
            {health.isPending && admin.checking}
            {health.isSuccess && admin.apiUp(health.data.version)}
            {health.isError && admin.apiDown}
          </p>
          {health.isError && (
            <Button loading={health.isFetching} onClick={() => void health.refetch()}>
              {text.retry}
            </Button>
          )}
        </CardBody>
      </Card>
    </>
  );
}
