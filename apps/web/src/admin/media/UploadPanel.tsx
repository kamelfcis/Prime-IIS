import { Badge, Button, Card, cn, Select } from '@prime/design-system';
import { PICTURE_TYPES, PUBLIC_FOLDERS, type PublicFolder } from '@prime/shared';
import { ImageUp } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { useText } from '../../lib/i18n';
import { MEDIA_TEXT } from './texts';
import { useUploads, type Upload } from './use-media';

const BADGES = {
  waiting: 'neutral',
  working: 'new',
  done: 'ok',
  reused: 'neutral',
  failed: 'no',
} as const satisfies Record<Upload['state'], string>;

function UploadRow({ upload }: { upload: Upload }) {
  const text = useText(MEDIA_TEXT);
  const { name, state, progress, error } = upload;
  return (
    <li className="flex flex-col gap-2 px-5 py-3">
      <div className="flex items-center justify-between gap-3">
        <bdi className="min-w-0 truncate font-medium">{name}</bdi>
        <Badge status={BADGES[state]}>{text.states[state]}</Badge>
      </div>
      {state === 'working' && (
        <div
          role="progressbar"
          aria-label={name}
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-border"
        >
          <div
            className="h-full bg-primary transition-[width] duration-(--duration-fast)"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      )}
      {error && <p className="text-small text-destructive">{error}</p>}
    </li>
  );
}

export function UploadPanel({
  folder,
  onFolderChange,
}: {
  folder: PublicFolder;
  onFolderChange: (folder: PublicFolder) => void;
}) {
  const text = useText(MEDIA_TEXT);
  const { uploads, isWorking, add, clear } = useUploads();
  const input = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);

  function drop(event: DragEvent) {
    event.preventDefault();
    setIsOver(false);
    add(event.dataTransfer.files, folder);
  }

  return (
    <Card>
      <div
        role="group"
        aria-label={text.choose}
        onDragOver={(event) => {
          event.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={(event) => {
          // Moving over a child is not leaving
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsOver(false);
        }}
        onDrop={drop}
        className={cn(
          'm-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 rounded-md border border-dashed border-input p-5',
          isOver && 'border-primary bg-accent',
        )}
      >
        <div className="flex items-center gap-4">
          <ImageUp
            aria-hidden
            className="size-8 shrink-0 text-muted-foreground"
            strokeWidth={1.5}
          />
          <div>
            <p className="text-body font-semibold max-md:hidden">{text.drop}</p>
            <p className="text-small text-muted-foreground">{text.types}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 max-md:w-full max-md:*:flex-1">
          <Select
            aria-label={text.uploadTo}
            value={folder}
            onValueChange={(value) => onFolderChange(value as PublicFolder)}
            options={PUBLIC_FOLDERS.map((value) => ({
              value,
              label: `${text.uploadTo}: ${text.folders[value]}`,
            }))}
            className="w-auto min-w-56"
          />
          <Button variant="primary" onClick={() => input.current?.click()}>
            {text.choose}
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={PICTURE_TYPES.join(',')}
            onChange={(event) => {
              add(event.target.files ?? [], folder);
              // The same file can be chosen again
              event.target.value = '';
            }}
          />
        </div>
      </div>
      {uploads.length > 0 && (
        <section aria-label={text.uploads} className="border-t">
          <ul aria-live="polite" className="max-h-80 divide-y overflow-y-auto">
            {uploads.map((upload) => (
              <UploadRow key={upload.key} upload={upload} />
            ))}
          </ul>
          {!isWorking && (
            <div className="flex justify-end border-t px-4 py-2">
              <Button variant="ghost" onClick={clear}>
                {text.clear}
              </Button>
            </div>
          )}
        </section>
      )}
    </Card>
  );
}
