import type { ReactNode } from 'react';

/**
 * Longer texts from the dashboard: an empty line starts a new paragraph, "## " a heading and "- " a
 * list. React writes everything as text, so nothing in it can become code.
 */
export function RichText({ children }: { children: string }) {
  const blocks = children.split(/\n\s*\n/).map((block) => block.trim());
  return blocks.filter(Boolean).map((block, index): ReactNode => {
    const lines = block.split('\n').map((line) => line.trim());
    if (block.startsWith('## ')) {
      const [title = '', ...rest] = lines;
      return (
        <div key={index} className="flex flex-col gap-3">
          <h2 className="text-item leading-[1.2] font-semibold rtl:leading-[1.4]">
            {title.slice(3)}
          </h2>
          {rest.length > 0 && <RichText>{rest.join('\n')}</RichText>}
        </div>
      );
    }
    if (lines.every((line) => line.startsWith('- '))) {
      return (
        <ul key={index} className="list-disc ps-6">
          {lines.map((line, at) => (
            <li key={at}>{line.slice(2)}</li>
          ))}
        </ul>
      );
    }
    return (
      <p key={index} className="whitespace-pre-line">
        {lines.join('\n')}
      </p>
    );
  });
}
