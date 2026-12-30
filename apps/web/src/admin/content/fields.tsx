import { Button, cn, Field, Input, Textarea } from '@prime/design-system';
import { LANGUAGES, type Language, type MediaItem, type PublicFolder } from '@prime/shared';
import { Image as ImageIcon, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useText } from '../../lib/i18n';
import { LibraryPicker } from '../media/LibraryPicker';
import { useSession } from '../session';
import { CONTENT_TEXT } from './texts';

type Errors = Record<string, string>;
type Pair = Record<Language, string>;

/** Text that is always in the direction of its own language, whatever the dashboard uses. */
export function TextControl({
  control,
  language,
  value,
  onChange,
  rows,
}: {
  control: object;
  language: Language;
  value: string;
  onChange: (value: string) => void;
  /** More than one line. */
  rows?: number | undefined;
}) {
  const props = {
    ...control,
    value,
    lang: language,
    dir: language === 'ar' ? 'rtl' : 'ltr',
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  };
  return rows ? (
    <Textarea {...props} rows={rows} />
  ) : (
    // An English text on an Arabic page starts at the left, like the text itself
    <Input {...props} className="rtl:text-start" />
  );
}

/** Two columns as soon as the form itself has the room, wherever it stands. */
export const Columns = ({ children }: { children: ReactNode }) => (
  <div className="@container">
    <div className="grid gap-4 @md:grid-cols-2">{children}</div>
  </div>
);

/** One text in both languages, side by side where there is room. */
export function PairField({
  label,
  value,
  onChange,
  errors,
  path,
  rows,
  required = false,
  hint,
}: {
  label: string;
  value: Pair;
  onChange: (value: Pair) => void;
  errors: Errors;
  /** The path of an error for each language. */
  path: (language: Language) => string;
  rows?: number;
  required?: boolean;
  hint?: string;
}) {
  const text = useText(CONTENT_TEXT);
  return (
    <Columns>
      {LANGUAGES.map((language) => (
        <Field
          key={language}
          label={text.inLanguage(label, text[language])}
          error={errors[path(language)]}
          required={required}
          {...(hint ? { hint } : {})}
        >
          {(control) => (
            <TextControl
              control={control}
              language={language}
              rows={rows}
              value={value[language]}
              onChange={(next) => onChange({ ...value, [language]: next })}
            />
          )}
        </Field>
      ))}
    </Columns>
  );
}

/** A list with one entry per line. Keeps empty lines while someone types. */
export function LinesControl({
  control,
  language,
  value,
  onChange,
}: {
  control: object;
  language: Language;
  value: readonly string[];
  onChange: (value: string[]) => void;
}) {
  const [typed, setTyped] = useState(value.join('\n'));
  const toLines = (all: string) =>
    all
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  // Another version was loaded
  const isOwn = toLines(typed).join('\n') === value.join('\n');
  return (
    <TextControl
      control={control}
      language={language}
      rows={4}
      value={isOwn ? typed : value.join('\n')}
      onChange={(next) => {
        setTyped(next);
        onChange(toLines(next));
      }}
    />
  );
}

/** Shows the chosen picture, and opens the library to change it. */
export function PictureField({
  label,
  stored,
  value,
  onChange,
  folder,
  error,
  hint,
  isLight = false,
  removeLabel,
}: {
  label: string;
  /** The picture that is saved now. A newly chosen one brings its own data. */
  stored: MediaItem | null;
  value: string | null;
  onChange: (mediaId: string | null) => void;
  folder?: PublicFolder;
  error?: string | undefined;
  hint?: string;
  /** A white picture, which only shows on a dark background. */
  isLight?: boolean;
  /** Another text for the button that removes it, or null to leave the button out. */
  removeLabel?: string | null;
}) {
  const text = useText(CONTENT_TEXT);
  const { language, permissions } = useSession();
  const [chosen, setChosen] = useState<{ id: string; thumbnailUrl: string; alt: string } | null>(
    null,
  );
  const alt = stored && ((language === 'ar' ? stored.altAr : stored.altEn) || stored.filename);
  const shown =
    value === null
      ? null
      : chosen?.id === value
        ? chosen
        : stored?.id === value
          ? { id: stored.id, thumbnailUrl: stored.thumbnailUrl, alt: alt ?? '' }
          : null;
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <p className="text-small font-medium">{label}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div
          className={cn(
            'flex h-20 w-30 items-center justify-center overflow-hidden rounded-md border',
            isLight ? 'bg-navy-900' : 'bg-muted',
          )}
        >
          {shown ? (
            <img src={shown.thumbnailUrl} alt={shown.alt} className="size-full object-contain" />
          ) : (
            <ImageIcon aria-hidden className="size-6 text-muted-foreground" />
          )}
        </div>
        {permissions.includes('media.manage') && (
          <LibraryPicker
            trigger={<Button>{value ? text.changePicture : text.choosePicture}</Button>}
            {...(value ? { selectedId: value } : {})}
            {...(folder ? { folder } : {})}
            onSelect={(id, item) => {
              setChosen(item);
              onChange(id);
            }}
          />
        )}
        {value && removeLabel !== null && (
          <Button variant="ghost" onClick={() => onChange(null)}>
            <X aria-hidden />
            {removeLabel ?? text.removePicture}
          </Button>
        )}
      </div>
      {hint && <p className="text-caption text-muted-foreground">{hint}</p>}
      {error && <p className="text-caption font-medium text-destructive">{error}</p>}
    </div>
  );
}

/** Locks everything while it is being saved, so nothing typed in between gets lost. */
export const FormFields = ({ isSaving, children }: { isSaving: boolean; children: ReactNode }) => (
  <fieldset disabled={isSaving} className="contents">
    {children}
  </fieldset>
);

/** The end of every form: what went wrong, and the button. */
export function FormEnd({
  form,
  children,
}: {
  form: {
    message: string | null;
    reload: (() => void) | null;
    isSaving: boolean;
    isDirty: boolean;
  };
  children?: ReactNode;
}) {
  const text = useText(CONTENT_TEXT);
  return (
    <div className="flex flex-col gap-3">
      {form.message && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="text-small font-medium text-destructive">{form.message}</p>
          {form.reload && <Button onClick={form.reload}>{text.loadNew}</Button>}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={form.isSaving} disabled={!form.isDirty}>
          {text.save}
        </Button>
        {children}
      </div>
    </div>
  );
}
