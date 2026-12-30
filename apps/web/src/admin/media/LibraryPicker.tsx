import { MediaPicker, Pagination } from '@prime/design-system';
import type { PublicFolder } from '@prime/shared';
import { useState, type ReactNode } from 'react';
import { useSession } from '../session';
import { MediaFilters } from './MediaFilters';
import { FIRST_PAGE, useMediaList, useSettled, type MediaFilter } from './use-media';

/** Chooses a picture from the library. Content forms use it from Phase 08 on. */
export function LibraryPicker({
  trigger,
  selectedId,
  onSelect,
  folder = 'all',
}: {
  trigger: ReactNode;
  selectedId?: string;
  onSelect: (mediaId: string, item: { id: string; thumbnailUrl: string; alt: string }) => void;
  /** Where the search starts. The user can look everywhere. */
  folder?: PublicFolder | 'all';
}) {
  const { language } = useSession();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MediaFilter>({ ...FIRST_PAGE, folder });
  const list = useMediaList({ ...filter, q: useSettled(search.trim()) });
  const items = (list.data?.items ?? []).map((item) => ({
    id: item.id,
    thumbnailUrl: item.thumbnailUrl,
    alt: (language === 'ar' ? item.altAr : item.altEn) || item.filename,
    isLogo: item.sources.length === 0,
  }));
  return (
    <MediaPicker
      trigger={trigger}
      items={items}
      status={list.data ? 'ready' : list.isError ? 'failed' : 'loading'}
      {...(selectedId ? { selectedId } : {})}
      onSelect={(item) => onSelect(item.id, item)}
      onRetry={() => void list.refetch()}
      toolbar={
        <MediaFilters
          search={search}
          onSearch={(value) => {
            setSearch(value);
            setFilter((now) => ({ ...now, page: 1 }));
          }}
          folder={filter.folder}
          onFolder={(next) => setFilter((now) => ({ ...now, folder: next, page: 1 }))}
        />
      }
      footer={
        list.data && (
          <Pagination
            page={filter.page}
            totalPages={Math.ceil(list.data.total / list.data.pageSize)}
            onPageChange={(page) => setFilter((now) => ({ ...now, page }))}
          />
        )
      }
    />
  );
}
