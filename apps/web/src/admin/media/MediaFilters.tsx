import { Input, Select } from '@prime/design-system';
import { PUBLIC_FOLDERS, type PublicFolder } from '@prime/shared';
import { useText } from '../../lib/i18n';
import { MEDIA_TEXT } from './texts';

type Folder = PublicFolder | 'all';

export function MediaFilters({
  search,
  onSearch,
  folder,
  onFolder,
}: {
  search: string;
  onSearch: (search: string) => void;
  folder: Folder;
  onFolder: (folder: Folder) => void;
}) {
  const text = useText(MEDIA_TEXT);
  return (
    <div className="flex flex-wrap gap-3">
      <Input
        type="search"
        aria-label={text.search}
        placeholder={text.search}
        value={search}
        onChange={(event) => onSearch(event.target.value)}
        className="min-w-0 flex-1 basis-60"
      />
      <Select
        aria-label={text.folder}
        value={folder}
        onValueChange={(value) => onFolder(value as Folder)}
        options={[
          { value: 'all', label: text.all },
          ...PUBLIC_FOLDERS.map((value) => ({ value, label: text.folders[value] })),
        ]}
        className="w-auto min-w-44 max-md:flex-1"
      />
    </div>
  );
}
