import { Check, ChevronDown } from 'lucide-react';
import { Select as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { controlClasses } from './field';

export type SelectOption = { value: string; label: string; disabled?: boolean };

type Props = Pick<ComponentProps<typeof Radix.Root>, 'value' | 'defaultValue' | 'onValueChange'> &
  Pick<ComponentProps<'button'>, 'id' | 'aria-describedby' | 'aria-invalid' | 'aria-label'> & {
    options: readonly SelectOption[];
    placeholder?: string;
    name?: string;
    disabled?: boolean;
    required?: boolean | undefined;
    className?: string;
  };

export function Select({
  options,
  placeholder,
  className,
  value,
  defaultValue,
  onValueChange,
  name,
  disabled,
  required,
  ...trigger
}: Props) {
  // Radix tells "not given" and "undefined" apart
  const root = Object.fromEntries(
    Object.entries({ value, defaultValue, onValueChange, name, disabled, required }).filter(
      ([, entry]) => entry !== undefined,
    ),
  );
  return (
    <Radix.Root {...root}>
      <Radix.Trigger
        className={cn(
          controlClasses,
          'inline-flex items-center justify-between gap-2 text-start data-placeholder:text-muted-foreground',
          className,
        )}
        {...trigger}
      >
        <span className="truncate">
          <Radix.Value placeholder={placeholder} />
        </span>
        <Radix.Icon asChild>
          <ChevronDown className="size-5 shrink-0 text-muted-foreground" />
        </Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          position="popper"
          sideOffset={6}
          className="z-(--layer-popover) max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-lg data-[state=open]:animate-fade-in"
        >
          <Radix.Viewport className="p-1">
            {options.map((option) => (
              <Radix.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled ?? false}
                className="flex min-h-(--touch) cursor-pointer items-center justify-between gap-3 rounded-sm px-3 text-small outline-none data-disabled:cursor-default data-disabled:opacity-40 data-highlighted:bg-row-hover"
              >
                <Radix.ItemText>{option.label}</Radix.ItemText>
                <Radix.ItemIndicator>
                  <Check className="size-4" />
                </Radix.ItemIndicator>
              </Radix.Item>
            ))}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
