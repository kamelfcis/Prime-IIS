import { Switch as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';

/** Needs a label: aria-label, or a <label> that points to its id. */
export function Switch({ className, ...props }: ComponentProps<typeof Radix.Root>) {
  return (
    <Radix.Root
      className={cn(
        // The 26 px track sits in a 44 px touch area
        'group relative inline-flex h-(--touch) w-11.5 shrink-0 items-center disabled:opacity-40',
        className,
      )}
      {...props}
    >
      <span className="h-6.5 w-full rounded-[13px] bg-input transition-colors duration-(--duration-fast) group-data-[state=checked]:bg-foreground" />
      <Radix.Thumb className="absolute start-[3px] size-5 rounded-[50%] bg-background transition-[inset-inline-start] duration-(--duration-fast) data-[state=checked]:start-[23px]" />
    </Radix.Root>
  );
}
