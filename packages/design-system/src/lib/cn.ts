import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  // A size never removes the line height that stands beside it
  override: { conflictingClassGroups: { 'font-size': [] } },
  extend: {
    // Our own text sizes. Without this, "text-small" would count as a colour.
    theme: {
      text: [
        ...['display', 'h1', 'h2', 'h3', 'h4', 'lead', 'body', 'small', 'caption'],
        ...[
          'hero-a',
          'hero-b',
          'hero-c',
          'section',
          'statement',
          'strong',
          'profile',
          'block',
          'tile-a',
          'tile-b',
          'item',
        ],
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
