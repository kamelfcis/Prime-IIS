import { CircleAlert, Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useUiLabels } from '../lib/ui';
import { Button } from './button';

export function Skeleton({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('block h-5 animate-pulse rounded-md bg-border', className)} />
  );
}

/** Keeps the space of the content that is on its way. */
export function LoadingRows({ rows = 4 }: { rows?: number }) {
  const labels = useUiLabels();
  return (
    <div role="status" className="flex flex-col gap-4 p-5">
      <span className="sr-only">{labels.loading}</span>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className={index % 2 ? 'w-3/5' : 'w-full'} />
      ))}
    </div>
  );
}

function Message({
  icon: Icon,
  title,
  body,
  action,
  tone,
}: {
  icon: LucideIcon;
  title: string;
  body: string | undefined;
  action: ReactNode;
  tone: string;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-11 text-center">
      <Icon aria-hidden className={cn('size-8', tone)} strokeWidth={1.5} />
      <p className="text-body font-semibold">{title}</p>
      {body && <p className="max-w-[44ch] text-small text-muted-foreground">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  icon = Inbox,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <Message icon={icon} title={title} body={body} action={action} tone="text-muted-foreground" />
  );
}

export function ErrorState({
  title,
  body,
  onRetry,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
}) {
  const labels = useUiLabels();
  return (
    <div role="alert">
      <Message
        icon={CircleAlert}
        title={title ?? labels.errorTitle}
        body={body}
        tone="text-destructive"
        action={onRetry && <Button onClick={onRetry}>{labels.retry}</Button>}
      />
    </div>
  );
}
