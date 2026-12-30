import { Button, Dialog, ErrorState, LoadingRows, toast } from '@prime/design-system';
import { LANGUAGES, previewLinkSchema, type Language } from '@prime/shared';
import { useQuery } from '@tanstack/react-query';
import { Copy, ExternalLink, Monitor, Smartphone, Tablet, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { send } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT } from '../errors';
import { useFormatTime } from '../format';
import { useSession } from '../session';
import { TEXT } from './texts';
import { useTemplateName, type Template } from './use-website';

const SIZES = { phone: 390, tablet: 820, desktop: 1440 } as const;
type Size = keyof typeof SIZES;
const ICONS: Record<Size, LucideIcon> = { phone: Smartphone, tablet: Tablet, desktop: Monitor };

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: ReactNode; name: string; lang?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-md bg-muted p-1">
      {options.map((option) => (
        <Button
          key={option.value}
          variant={option.value === value ? 'dark' : 'ghost'}
          aria-pressed={option.value === value}
          aria-label={option.name}
          lang={option.lang}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

/** Shows the page as wide as on the chosen screen, made smaller until it fits. */
export function Screen({
  src,
  document: srcDoc,
  title,
  width,
}: {
  src?: string;
  /** HTML instead of an address. It can neither run scripts nor reach the dashboard. */
  document?: string;
  title: string;
  width: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!box.current) return;
    const watcher = new ResizeObserver(([entry]) => {
      if (entry) setSpace(entry.contentRect);
    });
    watcher.observe(box.current);
    return () => watcher.disconnect();
  }, []);
  const scale = Math.min(1, space.width / width);
  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden rounded-md border bg-muted">
      {scale > 0 && (
        <iframe
          {...(srcDoc === undefined ? { src } : { srcDoc, sandbox: '' })}
          title={title}
          // Always from the left corner, because the size is calculated from there
          className="absolute top-0 origin-top-left bg-white"
          style={{
            left: (space.width - width * scale) / 2,
            width,
            height: space.height / scale,
            transform: `scale(${scale})`,
          }}
        />
      )}
    </div>
  );
}

/** One template in every size and both languages. */
export function Preview({
  template,
  draft = false,
  version = '',
}: {
  template: Template;
  /** With the saved changes that nobody published yet. */
  draft?: boolean;
  /** Another value loads the page again. */
  version?: string;
}) {
  const text = useText(TEXT);
  const errorText = useText(ERROR_TEXT);
  const formatTime = useFormatTime();
  const name = useTemplateName()(template);
  const [language, setLanguage] = useState<Language>(useSession().language);
  const [size, setSize] = useState<Size>('desktop');
  const link = useQuery({
    queryKey: ['preview-link', template.id, draft],
    queryFn: () =>
      send('POST', '/v1/website/preview-links', previewLinkSchema, {
        template: template.id,
        draft,
      }),
    // Each opening gets a link with its full time
    gcTime: 0,
    staleTime: Infinity,
    // A new link would load the page again while someone looks at it
    refetchOnMount: false,
  });
  const { data, refetch } = link;
  useEffect(() => {
    // Beside a form, the preview can stay open longer than its link is valid
    if (data && Date.parse(data.expiresAt) < Date.now() + 60_000) void refetch();
    // Only when the page loads again, not with every new link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  if (link.isError) {
    return <ErrorState title={errorText.failed} onRetry={() => void link.refetch()} />;
  }
  if (!link.data) return <LoadingRows />;

  const address = `/${language}?preview=${encodeURIComponent(link.data.token)}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(address, window.location.origin).href);
      toast(text.copied);
    } catch {
      toast.error(errorText.failed);
    }
  }
  return (
    <div className="flex h-full min-h-100 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Choice
          label={text.size}
          value={size}
          onChange={setSize}
          options={(Object.keys(SIZES) as Size[]).map((value) => {
            const Icon = ICONS[value];
            return { value, name: text.sizes[value], label: <Icon aria-hidden /> };
          })}
        />
        <Choice
          label={text.language}
          value={language}
          onChange={setLanguage}
          options={LANGUAGES.map((value) => {
            const label = value === 'ar' ? 'العربية' : 'English';
            return { value, name: label, label, lang: value };
          })}
        />
        <div className="ms-auto flex flex-wrap gap-2">
          <Button onClick={() => void copy()}>
            <Copy aria-hidden />
            {text.copy}
          </Button>
          <Button asChild>
            <a href={address} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              {text.open}
            </a>
          </Button>
        </div>
      </div>
      <Screen key={version} src={address} title={text.previewOf(name)} width={SIZES[size]} />
      <p className="text-caption text-muted-foreground">
        {text.expires(formatTime(link.data.expiresAt))}
      </p>
    </div>
  );
}

export function PreviewDialog({
  template,
  draft = false,
  footer,
  onClose,
}: {
  template: Template | null;
  draft?: boolean;
  footer: ReactNode;
  onClose: () => void;
}) {
  const text = useText(TEXT);
  const nameOf = useTemplateName();
  return (
    <Dialog
      size="full"
      title={template ? text.previewOf(nameOf(template)) : ''}
      open={!!template}
      onOpenChange={onClose}
      footer={footer}
    >
      {template && <Preview template={template} draft={draft} />}
    </Dialog>
  );
}
