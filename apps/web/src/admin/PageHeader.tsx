import type { ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3.5">
      <div>
        <title>{`${title} | PRIME IIS`}</title>
        <h1 className="wrap-anywhere text-[30px] leading-tight font-bold">{title}</h1>
        {description && <p className="mt-1 max-w-160 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  );
}
