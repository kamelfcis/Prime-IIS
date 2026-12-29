import { DropdownMenu as Radix } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../lib/cn';

export function DropdownMenu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          className="z-(--layer-popover) min-w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg data-[state=open]:animate-fade-in"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

export function DropdownItem({
  destructive = false,
  className,
  ...props
}: ComponentProps<typeof Radix.Item> & { destructive?: boolean }) {
  return (
    <Radix.Item
      className={cn(
        'flex min-h-(--touch) cursor-pointer items-center gap-3 rounded-sm px-3 text-small font-medium outline-none data-disabled:cursor-default data-disabled:opacity-40 data-highlighted:bg-row-hover [&_svg]:size-5',
        destructive && 'text-destructive data-highlighted:bg-status-no-surface',
        className,
      )}
      {...props}
    />
  );
}

export function DropdownSeparator() {
  return <Radix.Separator className="my-1 h-px bg-border" />;
}
