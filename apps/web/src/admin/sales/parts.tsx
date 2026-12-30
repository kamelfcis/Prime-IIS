import {
  Button,
  Card,
  CardBody,
  CardHeader,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingRows,
  Pagination,
  Select,
  type Column,
} from '@prime/design-system';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import type { z } from 'zod';
import { api } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT } from '../errors';
import { useFormatTime } from '../format';
import { useSettled } from '../media/use-media';
import { SALES_TEXT } from './texts';

const ALL = 'all';

/** The address holds the opened entry, so "back" and a sent link work. */
export function useOpened(): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams();
  return [params.get('id'), (id) => setParams(id ? { id } : {})];
}

/** Search, status filter, table and pages. */
export function EntryList<Answer, Row extends { id: string }, Status extends string>({
  path,
  schema,
  rowsOf,
  totalOf,
  pageSize,
  statuses,
  columns,
  caption,
  empty,
  nameOf,
  onOpen,
}: {
  path: string;
  schema: z.ZodType<Answer>;
  rowsOf: (answer: Answer) => Row[];
  totalOf: (answer: Answer) => number;
  pageSize: number;
  statuses: Record<Status, string>;
  columns: readonly Column<Row>[];
  caption: string;
  empty: string;
  nameOf: (row: Row) => string;
  onOpen: (id: string) => void;
}) {
  const text = useText(SALES_TEXT);
  const errorText = useText(ERROR_TEXT);
  const [search, setSearch] = useState('');
  const [{ status, page }, setFilter] = useState({ status: ALL, page: 1 });
  const q = useSettled(search.trim());
  const query = new URLSearchParams({
    page: String(page),
    ...(q ? { q } : {}),
    ...(status === ALL ? {} : { status }),
  }).toString();
  const list = useQuery({
    queryKey: [path, 'list', query],
    queryFn: ({ signal }) => api(`${path}?${query}`, schema, { signal }),
    placeholderData: keepPreviousData,
    // Requests arrive while the page is open
    refetchInterval: 60_000,
  });
  const total = list.data === undefined ? 0 : totalOf(list.data);
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  // Someone else changed entries, and this page does not exist any more
  if (list.data !== undefined && !list.isPlaceholderData && page > lastPage) {
    setFilter({ status, page: lastPage });
  }
  return (
    <Card>
      <div className="flex flex-wrap gap-3 border-b p-4">
        <Input
          type="search"
          aria-label={text.search}
          placeholder={text.search}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setFilter((now) => ({ ...now, page: 1 }));
          }}
          className="min-w-0 flex-[1_1_220px]"
        />
        <Select
          aria-label={text.status}
          value={status}
          onValueChange={(value) => setFilter({ status: value, page: 1 })}
          options={[
            { value: ALL, label: text.all },
            ...Object.entries<string>(statuses).map(([value, label]) => ({ value, label })),
          ]}
          className="w-44"
        />
      </div>
      {list.isError && list.data === undefined ? (
        <ErrorState title={errorText.failed} onRetry={() => void list.refetch()} />
      ) : list.data === undefined ? (
        <LoadingRows />
      ) : (
        <DataTable
          caption={caption}
          columns={columns}
          rows={rowsOf(list.data)}
          rowKey={({ id }) => id}
          actionsLabel={text.actions}
          actions={(row) => (
            <Button
              variant="ghost"
              size="icon"
              aria-label={text.open(nameOf(row))}
              onClick={() => onOpen(row.id)}
            >
              <ArrowRight aria-hidden className="rtl:-scale-x-100" />
            </Button>
          )}
          empty={<EmptyState title={q || status !== ALL ? text.noMatch : empty} />}
        />
      )}
      {total > pageSize && (
        <Pagination
          page={page}
          totalPages={lastPage}
          onPageChange={(next) => setFilter((now) => ({ ...now, page: next }))}
        />
      )}
    </Card>
  );
}

export function BackButton({ onClick }: { onClick: () => void }) {
  const text = useText(SALES_TEXT);
  return (
    <Button variant="ghost" className="self-start" onClick={onClick}>
      <ArrowRight aria-hidden className="ltr:-scale-x-100" />
      {text.back}
    </Button>
  );
}

export function Panel({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader title={title} actions={actions} />
      <CardBody className="flex flex-col gap-5">{children}</CardBody>
    </Card>
  );
}

/** Who did what and when, oldest first. */
export function Timeline({
  entries,
}: {
  entries: readonly {
    id: string;
    what: ReactNode;
    who: string | null;
    note?: string | null;
    createdAt: string;
  }[];
}) {
  const text = useText(SALES_TEXT);
  const formatTime = useFormatTime();
  return (
    <ol className="flex flex-col gap-4">
      {entries.map(({ id, what, who, note, createdAt }) => (
        <li key={id} className="border-s-2 ps-4">
          <p className="font-medium wrap-anywhere">{what}</p>
          {note && <p className="whitespace-pre-line text-small wrap-anywhere">{note}</p>}
          <p className="text-caption text-muted-foreground">
            <bdi>{who ?? text.system}</bdi> · <bdi>{formatTime(createdAt)}</bdi>
          </p>
        </li>
      ))}
    </ol>
  );
}
