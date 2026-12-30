import { noAnswer, send, api } from '../../lib/api';
import { refreshAll } from '../../lib/query-client';
import {
  itemPageSchema,
  storedItemSchema,
  type ItemInput,
  type ItemKind,
  type PublishStatus,
  type StoredItem,
} from '@prime/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';

export type ItemFilter = { q: string; status: PublishStatus | 'all'; page: number };
export const ALL_ITEMS: ItemFilter = { q: '', status: 'all', page: 1 };
const keyOf = (kind: ItemKind) => ['content', kind];

export const useItems = <Kind extends ItemKind>(kind: Kind, { q, status, page }: ItemFilter) =>
  useQuery({
    queryKey: [...keyOf(kind), { q, status, page }],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        page: String(page),
        ...(q ? { q } : {}),
        ...(status === 'all' ? {} : { status }),
      });
      return api(`/v1/content/${kind}?${query}`, itemPageSchema(kind), { signal });
    },
    placeholderData: keepPreviousData,
  });

/** Every entry of a list, for a choice in another form. */
export const useAllItems = <Kind extends ItemKind>(kind: Kind) =>
  useQuery({
    queryKey: [...keyOf(kind), 'all'],
    queryFn: async ({ signal }) => {
      const items: StoredItem<Kind>[] = [];
      for (let page = 1; ; page += 1) {
        const path = `/v1/content/${kind}?page=${page}`;
        const answer = await api(path, itemPageSchema(kind), { signal });
        items.push(...answer.items);
        if (!answer.items.length || items.length >= answer.total) return items;
      }
    },
  });

/** One entry, wherever it stands in the list. */
export const useItem = <Kind extends ItemKind>(kind: Kind, id: string | null) =>
  useQuery({
    queryKey: [...keyOf(kind), 'one', id],
    queryFn: ({ signal }) => api(`/v1/content/${kind}/${id}`, storedItemSchema(kind), { signal }),
    enabled: id !== null,
  });

export function useItemActions<Kind extends ItemKind>(kind: Kind) {
  const client = useQueryClient();
  const base = `/v1/content/${kind}`;
  const schema = storedItemSchema(kind);
  /** The list, its use in other lists, the pictures' uses, and whether something can be published. */
  const refresh = () => refreshAll(client);
  const after = async <T>(change: Promise<T>): Promise<T> => {
    try {
      return await change;
    } finally {
      await refresh();
    }
  };
  return {
    create: (values: ItemInput<Kind>) => after(send('POST', base, schema, values)),
    save: (id: string, values: ItemInput<Kind>, seenAt: string) =>
      after<StoredItem<Kind>>(send('PUT', `${base}/${id}`, schema, { ...values, seenAt })),
    show: (id: string, isShown: boolean) =>
      after(
        send('PATCH', `${base}/${id}/status`, schema, { status: isShown ? 'published' : 'draft' }),
      ),
    move: (id: string, direction: 'up' | 'down') =>
      after(send('POST', `${base}/${id}/move`, noAnswer, { direction })),
    remove: (id: string) => after(send('DELETE', `${base}/${id}`, noAnswer)),
  };
}
