import type { Key, ReactNode } from 'react';
import { cn } from '../lib/cn';

export type Column<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Numbers line up at the end of the cell. */
  numeric?: boolean;
  /** The heading of the card on phones. Mark one column. */
  primary?: boolean;
};

/** A table from 768 px up, and a list of cards below. */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  actions,
  actionsLabel,
  empty,
}: {
  /** Read by screen readers. */
  caption: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
  actions?: (row: Row) => ReactNode;
  actionsLabel?: string;
  empty: ReactNode;
}) {
  if (rows.length === 0) return <>{empty}</>;
  const primary = columns.find((column) => column.primary) ?? columns[0];

  return (
    <>
      <div
        role="region"
        aria-label={caption}
        // Keyboard users must be able to scroll it
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        // "relative" keeps the hidden heading of the last column from widening the page
        className="relative overflow-x-auto max-md:hidden"
      >
        <table className="w-full border-collapse text-small">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.id}
                  scope="col"
                  className={cn(
                    'border-b px-4 py-3 text-start font-semibold whitespace-nowrap text-muted-foreground',
                    column.numeric && 'text-end',
                  )}
                >
                  {column.header}
                </th>
              ))}
              {actions && (
                <th scope="col" className="border-b px-4 py-3">
                  <span className="sr-only">{actionsLabel}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="[&>tr:last-child>td]:border-b-0">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-row-hover">
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn(
                      'h-(--table-row) border-b px-4',
                      column.numeric && 'text-end tabular-nums',
                      column === primary && 'font-semibold',
                    )}
                  >
                    {column.cell(row)}
                  </td>
                ))}
                {actions && (
                  <td className="border-b px-4">
                    <div className="flex justify-end">{actions(row)}</div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul aria-label={caption} className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 py-2 font-semibold wrap-anywhere">{primary?.cell(row)}</div>
              {actions?.(row)}
            </div>
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-small">
              {columns
                .filter((column) => column !== primary)
                .map((column) => (
                  <div key={column.id} className="contents">
                    <dt className="text-muted-foreground">{column.header}</dt>
                    <dd className="text-end wrap-anywhere">{column.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
