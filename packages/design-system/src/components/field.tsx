import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { useUiLabels } from '../lib/ui';

export const controlClasses = [
  'w-full min-h-(--control) rounded-md border border-input bg-card px-3 py-2 text-[16px] text-card-foreground',
  'placeholder:text-muted-foreground',
  'focus-visible:border-foreground focus-visible:outline-offset-0',
  'disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60',
  'aria-invalid:border-destructive',
].join(' ');

type ControlProps = {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
  required: boolean | undefined;
};

export type FieldProps = {
  label: string;
  hint?: string;
  error?: string | undefined;
  required?: boolean;
  className?: string;
  /** Receives the ids that connect label, hint and error to the control. */
  children: (control: ControlProps) => ReactNode;
};

export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId();
  const labels = useUiLabels();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-small font-medium">
        {label}
        {required && (
          <span className="ms-1 text-destructive" title={labels.required} aria-hidden>
            *
          </span>
        )}
      </label>
      {children({
        id,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : undefined,
        required,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-caption text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-caption font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
