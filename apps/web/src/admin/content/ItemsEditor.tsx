import {
  Button,
  Card,
  CardBody,
  CardHeader,
  cn,
  ConfirmDialog,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingRows,
  Pagination,
  Select,
  Switch,
  toast,
  useMediaQuery,
} from '@prime/design-system';
import {
  ITEM_PAGE_SIZE,
  type ItemInput,
  type ItemKind,
  type PublishStatus,
  type StoredItem,
} from '@prime/shared';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT } from '../errors';
import { useSettled } from '../media/use-media';
import { PageHeader } from '../PageHeader';
import { FormEnd, FormFields } from './fields';
import { PublishBar } from './PublishBar';
import { CONTENT_TEXT } from './texts';
import { useEntityForm, type Form } from './use-form';
import { ALL_ITEMS, useItem, useItemActions, useItems, type ItemFilter } from './use-items';

const NEW = 'new';
const WIDE = '(min-width: 1024px)';
const BEFORE_ANY = '1970-01-01T00:00:00.000Z';

type Shown = { title: string; detail?: string };
export type EditorOptions<Kind extends ItemKind> = {
  kind: Kind;
  /** An empty form. */
  blank: ItemInput<Kind>;
  describe: (item: StoredItem<Kind>) => Shown;
  hasPictures?: boolean;
  fields: (form: Form<ItemInput<Kind>>, item: StoredItem<Kind> | null) => ReactNode;
};

/**
 * The form of one entry, beside the list or in a window. It stays the same form when the window
 * size changes, so nothing typed gets lost.
 */
function ItemPanel<Kind extends ItemKind>({
  options,
  item,
  onSelect,
}: {
  options: EditorOptions<Kind>;
  item: StoredItem<Kind> | null;
  onSelect: (id: string | null, replace?: boolean) => void;
}) {
  const text = useText(CONTENT_TEXT);
  const { create, save, remove } = useItemActions(options.kind);
  const isWide = useMediaQuery(WIDE);
  const form = useEntityForm<ItemInput<Kind>>(
    item ?? { values: options.blank, updatedAt: BEFORE_ANY },
    async (values, seenAt) => {
      if (item) return save(item.id, values, seenAt);
      const created = await create(values);
      // After the form knows that everything is saved
      setTimeout(() => onSelect(created.id, true));
      return created;
    },
  );
  const title = item ? text.edit : text.kinds[options.kind].add;
  const removal = item && (
    <ConfirmDialog
      trigger={
        <Button variant="destructive-ghost">
          <Trash2 aria-hidden />
          {text.remove}
        </Button>
      }
      title={text.removeTitle(options.describe(item).title)}
      description={text.removeBody}
      confirmLabel={text.remove}
      failedMessage={text.removeFailed}
      onConfirm={async () => {
        await remove(item.id);
        form.release();
        onSelect(null, true);
        toast(text.removed);
      }}
    />
  );
  const content = (
    <form noValidate onSubmit={(event) => void form.submit(event)} className="flex flex-col gap-5">
      <FormFields isSaving={form.isSaving}>{options.fields(form, item)}</FormFields>
      <FormEnd form={form}>{!isWide && removal}</FormEnd>
    </form>
  );
  return isWide ? (
    <Card>
      <CardHeader title={title} actions={removal} />
      <CardBody>{content}</CardBody>
    </Card>
  ) : (
    <Dialog title={title} size="large" open onOpenChange={() => onSelect(null)}>
      {content}
    </Dialog>
  );
}

function ItemRow<Kind extends ItemKind>({
  options,
  item,
  isSelected,
  canMove,
  isFirst,
  isLast,
  onSelect,
}: {
  options: EditorOptions<Kind>;
  item: StoredItem<Kind>;
  isSelected: boolean;
  canMove: boolean;
  isFirst: boolean;
  isLast: boolean;
  onSelect: () => void;
}) {
  const text = useText(CONTENT_TEXT);
  const errorText = useText(ERROR_TEXT);
  const { move, show } = useItemActions(options.kind);
  const [isBusy, setBusy] = useState(false);
  const { title, detail } = options.describe(item);
  async function run(work: Promise<unknown>) {
    setBusy(true);
    try {
      await work;
    } catch {
      toast.error(errorText.notSaved);
    } finally {
      setBusy(false);
    }
  }
  return (
    <li
      className={cn(
        'flex items-center gap-1 border-b ps-2 pe-3 last:border-b-0',
        isSelected && 'bg-row-hover outline-2 -outline-offset-2 outline-foreground',
      )}
    >
      <button
        type="button"
        aria-current={isSelected}
        onClick={onSelect}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-2 py-2 text-start -outline-offset-2"
      >
        {options.hasPictures && (
          <span className="h-11 w-15 shrink-0 overflow-hidden rounded-sm bg-muted">
            {item.picture && (
              <img
                src={item.picture.thumbnailUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover"
              />
            )}
          </span>
        )}
        <span className="min-w-0">
          <span className="block font-semibold wrap-anywhere">{title}</span>
          {detail && (
            <span className="block truncate text-small text-muted-foreground">
              <bdi>{detail}</bdi>
            </span>
          )}
        </span>
      </button>
      {canMove && (
        <span className="flex max-sm:flex-col">
          <Button
            variant="ghost"
            size="icon"
            aria-label={text.up(title)}
            // Stays focusable at the ends, so the keyboard keeps its place
            aria-disabled={isFirst || isBusy}
            className={cn(isFirst && 'opacity-30')}
            onClick={() => !isFirst && !isBusy && void run(move(item.id, 'up'))}
          >
            <ChevronUp aria-hidden />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={text.down(title)}
            aria-disabled={isLast || isBusy}
            className={cn(isLast && 'opacity-30')}
            onClick={() => !isLast && !isBusy && void run(move(item.id, 'down'))}
          >
            <ChevronDown aria-hidden />
          </Button>
        </span>
      )}
      <Switch
        aria-label={text.show(title)}
        checked={item.status === 'published'}
        onCheckedChange={(isShown) => void run(show(item.id, isShown))}
      />
    </li>
  );
}

function Filters({
  search,
  onSearch,
  status,
  onStatus,
}: {
  search: string;
  onSearch: (value: string) => void;
  status: ItemFilter['status'];
  onStatus: (value: ItemFilter['status']) => void;
}) {
  const text = useText(CONTENT_TEXT);
  return (
    <div className="flex flex-wrap gap-3 border-b p-4">
      <Input
        type="search"
        aria-label={text.search}
        placeholder={text.search}
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        className="min-w-0 flex-[1_1_180px]"
      />
      <Select
        aria-label={text.status}
        value={status}
        onValueChange={(value) => onStatus(value as PublishStatus | 'all')}
        options={(['all', 'published', 'draft'] as const).map((value) => ({
          value,
          label: text.statuses[value],
        }))}
        className="w-32"
      />
    </div>
  );
}

/**
 * The approved layout for lists: entries on one side, the form of the chosen one beside it. On small
 * screens the form opens in a window. The address holds the choice, so "back" works.
 */
export function ItemsEditor<Kind extends ItemKind>({
  options,
  withHeader = true,
}: {
  options: EditorOptions<Kind>;
  /** Without it, the list is a part of another screen. */
  withHeader?: boolean;
}) {
  const { kind } = options;
  const text = useText(CONTENT_TEXT);
  const errorText = useText(ERROR_TEXT);
  const own = text.kinds[kind];
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(ALL_ITEMS);
  const q = useSettled(search.trim());
  const list = useItems(kind, { ...filter, q });
  const isWide = useMediaQuery(WIDE);

  const items = list.data?.items ?? [];
  const total = list.data?.total ?? 0;
  const selectedId = params.get('item');
  const isNew = selectedId === NEW;
  // Read on its own, because a search or another page of the list must not close the form
  const opened = useItem(kind, isNew ? null : selectedId);
  const selected = opened.data ?? items.find(({ id }) => id === selectedId) ?? null;
  const lastPage = Math.max(1, Math.ceil(total / ITEM_PAGE_SIZE));
  // The last entry of the last page was deleted
  if (list.data && !list.isPlaceholderData && filter.page > lastPage) {
    setFilter({ ...filter, page: lastPage });
  }
  const isFiltered = q !== '' || filter.status !== 'all';
  const select = (id: string | null, replace = false) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        if (id) next.set('item', id);
        else next.delete('item');
        return next;
      },
      { replace, preventScrollReset: true },
    );

  const add = (
    <Button variant="primary" disabled={isNew} onClick={() => select(NEW)}>
      <Plus aria-hidden />
      {own.add}
    </Button>
  );
  return (
    <>
      {withHeader ? (
        <>
          <PageHeader title={own.title} description={own.body} actions={add} />
          <PublishBar />
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-160 text-muted-foreground">{own.body}</p>
          {add}
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <Card>
          <Filters
            search={search}
            onSearch={(value) => {
              setSearch(value);
              setFilter((now) => ({ ...now, page: 1 }));
            }}
            status={filter.status}
            onStatus={(status) => setFilter((now) => ({ ...now, status, page: 1 }))}
          />
          {list.isError && !list.data ? (
            <ErrorState title={errorText.failed} onRetry={() => void list.refetch()} />
          ) : !list.data ? (
            <LoadingRows />
          ) : items.length === 0 ? (
            <EmptyState title={isFiltered ? text.noMatch : own.empty} />
          ) : (
            <ul aria-label={own.title}>
              {items.map((item, index) => {
                const place = (filter.page - 1) * ITEM_PAGE_SIZE + index;
                return (
                  <ItemRow
                    key={item.id}
                    options={options}
                    item={item}
                    isSelected={item.id === selectedId}
                    canMove={!isFiltered && total > 1}
                    isFirst={place === 0}
                    isLast={place === total - 1}
                    onSelect={() => select(item.id)}
                  />
                );
              })}
            </ul>
          )}
          {isFiltered && items.length > 1 && (
            <p className="border-t p-4 text-caption text-muted-foreground">{text.moveHint}</p>
          )}
          {total > ITEM_PAGE_SIZE && (
            <Pagination
              page={filter.page}
              totalPages={lastPage}
              onPageChange={(page) => setFilter((now) => ({ ...now, page }))}
            />
          )}
        </Card>
        {isNew || selected ? (
          <ItemPanel key={selectedId} options={options} item={selected} onSelect={select} />
        ) : (
          isWide && (
            <Card>
              <CardHeader title={text.edit} />
              <CardBody>
                {opened.isLoading ? (
                  <LoadingRows />
                ) : (
                  <p className="text-muted-foreground">{text.choose}</p>
                )}
              </CardBody>
            </Card>
          )
        )}
      </div>
    </>
  );
}
