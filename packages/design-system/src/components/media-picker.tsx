import { Check, Image as ImageIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useUiLabels } from '../lib/ui';
import { Dialog } from './dialog';
import { EmptyState, ErrorState, LoadingRows } from './states';

export type MediaItem = { id: string; thumbnailUrl: string; alt: string };

/** Chooses one picture. Phase 05 connects it to the media library. */
export function MediaPicker({
  trigger,
  items,
  status,
  selectedId,
  onSelect,
  onRetry,
}: {
  trigger: ReactNode;
  items: readonly MediaItem[];
  status: 'loading' | 'ready' | 'failed';
  selectedId?: string;
  onSelect: (item: MediaItem) => void;
  onRetry: () => void;
}) {
  const labels = useUiLabels();
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      trigger={trigger}
      title={labels.chooseImage}
      size="large"
      open={open}
      onOpenChange={setOpen}
    >
      {status === 'loading' && <LoadingRows />}
      {status === 'failed' && <ErrorState onRetry={onRetry} />}
      {status === 'ready' && items.length === 0 && (
        <EmptyState icon={ImageIcon} title={labels.noImages} />
      )}
      {status === 'ready' && items.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">
          {items.map((item) => {
            const selected = item.id === selectedId;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onSelect(item);
                    setOpen(false);
                  }}
                  className={cn(
                    'relative block w-full overflow-hidden rounded-md border hover:border-foreground',
                    selected && 'border-foreground ring-2 ring-foreground',
                  )}
                >
                  <img
                    src={item.thumbnailUrl}
                    alt={item.alt}
                    loading="lazy"
                    className="aspect-3/2 w-full bg-muted object-cover"
                  />
                  {selected && (
                    <span className="absolute end-2 top-2 rounded-sm bg-foreground p-1 text-background">
                      <Check aria-hidden className="size-4" />
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
