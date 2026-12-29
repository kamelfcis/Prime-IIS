import type { ComponentProps } from 'react';
import { cn } from '../lib/cn';
import { controlClasses } from './field';

const LATIN_TYPES = new Set(['email', 'tel', 'url', 'number']);

export function Input({ className, type = 'text', dir, ...props }: ComponentProps<'input'>) {
  // Emails, phones and links are always written left to right
  const direction = dir ?? (LATIN_TYPES.has(type) ? 'ltr' : undefined);
  return (
    <input
      type={type}
      dir={direction}
      // On an Arabic page they still start at the right edge, like the other fields
      className={cn(controlClasses, direction === 'ltr' && 'rtl:text-end', className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(controlClasses, 'min-h-24 resize-y', className)} {...props} />;
}
