import { X } from 'lucide-react';
import { Dialog as Radix } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useUiLabels } from '../lib/ui';
import { Button } from './button';

const OVERLAY =
  'fixed inset-0 z-(--layer-overlay) bg-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in';

type OverlayProps = {
  title: string;
  description?: string;
  children: ReactNode;
  /** The element that opens it. Focus returns there on closing. */
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function rootProps({ open, onOpenChange }: Pick<OverlayProps, 'open' | 'onOpenChange'>) {
  return {
    ...(open === undefined ? {} : { open }),
    ...(onOpenChange ? { onOpenChange } : {}),
  };
}

export function CloseButton({ className }: { className?: string }) {
  const labels = useUiLabels();
  return (
    <Radix.Close asChild>
      <Button variant="ghost" size="icon" aria-label={labels.close} className={className}>
        <X aria-hidden />
      </Button>
    </Radix.Close>
  );
}

/** Fills the screen on phones and sits in the middle on larger screens. */
export function Dialog({
  title,
  description,
  children,
  trigger,
  footer,
  size = 'medium',
  ...state
}: OverlayProps & { footer?: ReactNode; size?: 'medium' | 'large' | 'full' }) {
  return (
    <Radix.Root {...rootProps(state)}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={OVERLAY} />
        <Radix.Content
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed inset-0 z-(--layer-dialog) flex flex-col bg-popover text-popover-foreground outline-none data-[state=open]:animate-rise-in',
            'md:inset-0 md:m-auto md:h-fit md:max-h-[86dvh] md:rounded-lg md:shadow-lg',
            size === 'full' &&
              'md:h-[calc(100dvh-48px)] md:max-h-none md:w-[min(1600px,calc(100vw-48px))]',
            size === 'large' && 'md:w-[min(900px,calc(100vw-48px))]',
            size === 'medium' && 'md:w-[min(560px,calc(100vw-48px))]',
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b py-3 ps-5 pe-3">
            <div className="py-2">
              <Radix.Title className="text-[20px] leading-tight font-semibold">{title}</Radix.Title>
              {description && (
                <Radix.Description className="mt-1 text-small text-muted-foreground">
                  {description}
                </Radix.Description>
              )}
            </div>
            <CloseButton />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
          {footer && (
            <div className="flex flex-wrap justify-end gap-3 border-t px-5 py-4 max-md:*:flex-1">
              {footer}
            </div>
          )}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Slides in from the start or end of the reading direction. */
export function Drawer({
  title,
  description,
  children,
  trigger,
  side = 'start',
  className,
  header,
  id,
  onNavigated,
  ...state
}: OverlayProps & {
  side?: 'start' | 'end';
  className?: string;
  /** Shown beside the close button. The title stays available to screen readers. */
  header?: ReactNode;
  id?: string;
  /**
   * Called when a link inside the drawer closed it. Move focus to the new content here.
   * Without it, focus would go back to the button and scroll the page up again.
   */
  onNavigated?: () => void;
}) {
  const navigated = useRef(false);
  return (
    <Radix.Root {...rootProps(state)}>
      {trigger && <Radix.Trigger asChild>{trigger}</Radix.Trigger>}
      <Radix.Portal>
        <Radix.Overlay className={OVERLAY} />
        <Radix.Content
          id={id}
          onClick={(event) => {
            navigated.current = event.target instanceof Element && !!event.target.closest('a');
          }}
          onCloseAutoFocus={(event) => {
            if (!navigated.current || !onNavigated) return;
            navigated.current = false;
            event.preventDefault();
            onNavigated();
          }}
          {...(description ? {} : { 'aria-describedby': undefined })}
          className={cn(
            'fixed inset-y-0 z-(--layer-dialog) flex w-[min(320px,86vw)] flex-col overflow-y-auto overscroll-contain bg-popover text-popover-foreground shadow-lg outline-none',
            'data-[state=closed]:animate-drawer-out data-[state=open]:animate-drawer-in',
            side === 'start'
              ? 'start-0 [--from:-100%] rtl:[--from:100%]'
              : 'end-0 [--from:100%] rtl:[--from:-100%]',
            className,
          )}
        >
          <div className="flex min-h-(--bar-height) items-center justify-between gap-3 ps-5 pe-3">
            {header}
            <Radix.Title className={header ? 'sr-only' : 'text-[20px] leading-tight font-semibold'}>
              {title}
            </Radix.Title>
            <CloseButton className="ms-auto" />
          </div>
          {description && (
            <Radix.Description className="px-5 text-small text-muted-foreground">
              {description}
            </Radix.Description>
          )}
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
