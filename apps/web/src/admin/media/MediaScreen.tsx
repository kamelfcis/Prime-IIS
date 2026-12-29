import {
  Card,
  EmptyState,
  ErrorState,
  LoadingRows,
  Pagination,
  PictureThumb,
} from '@prime/design-system';
import type { MediaItem, PublicFolder } from '@prime/shared';
import { Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT } from '../errors';
import { PageHeader } from '../PageHeader';
import { MediaDialog } from './MediaDialog';
import { MediaFilters } from './MediaFilters';
import { MEDIA_TEXT } from './texts';
import { UploadPanel } from './UploadPanel';
import { FIRST_PAGE, useMediaList, useSettled } from './use-media';

export function MediaScreen() {
  const text = useText(MEDIA_TEXT);
  const errorText = useText(ERROR_TEXT);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(FIRST_PAGE);
  const [uploadFolder, setUploadFolder] = useState<PublicFolder>('website');
  const [opened, setOpened] = useState<MediaItem | null>(null);
  const q = useSettled(search.trim());
  const list = useMediaList({ ...filter, q });
  // Deleting the only picture of the last page leaves that page empty
  const lastPage = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : null;
  if (lastPage && !list.isPlaceholderData && filter.page > lastPage) {
    setFilter({ ...filter, page: lastPage });
  }
  const isFiltered = Boolean(q) || filter.folder !== 'all';

  return (
    <>
      <PageHeader title={text.title} description={text.body} />
      <UploadPanel folder={uploadFolder} onFolderChange={setUploadFolder} />
      <Card>
        <div className="border-b p-4">
          <MediaFilters
            search={search}
            onSearch={(value) => {
              setSearch(value);
              setFilter((now) => ({ ...now, page: 1 }));
            }}
            folder={filter.folder}
            onFolder={(folder) => {
              setFilter((now) => ({ ...now, folder, page: 1 }));
              // Whoever looks at a folder most likely wants to add to it
              if (folder !== 'all') setUploadFolder(folder);
            }}
          />
        </div>
        {list.data ? (
          list.data.items.length ? (
            <>
              <p role="status" className="px-4 pt-4 text-small text-muted-foreground">
                {text.count(list.data.total)}
              </p>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,150px),1fr))] gap-4 p-4">
                {list.data.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-label={text.open(item.filename)}
                      onClick={() => setOpened(item)}
                      className="block w-full overflow-hidden rounded-md border text-start hover:border-foreground"
                    >
                      <PictureThumb
                        thumbnailUrl={item.thumbnailUrl}
                        alt=""
                        isLogo={item.sources.length === 0}
                      />
                      <span dir="auto" className="block truncate px-3 py-2 text-small">
                        {item.filename}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <Pagination
                page={filter.page}
                totalPages={lastPage ?? 1}
                onPageChange={(page) => setFilter((now) => ({ ...now, page }))}
              />
            </>
          ) : isFiltered ? (
            <EmptyState icon={ImageIcon} title={text.nothingFound} />
          ) : (
            <EmptyState icon={ImageIcon} title={text.empty} body={text.emptyBody} />
          )
        ) : list.isError ? (
          <ErrorState title={errorText.failed} onRetry={() => void list.refetch()} />
        ) : (
          <LoadingRows />
        )}
      </Card>
      <MediaDialog item={opened} onClose={() => setOpened(null)} />
    </>
  );
}
