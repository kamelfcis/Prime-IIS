import { toast } from '@prime/design-system';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../../lib/api';
import { useText } from '../../lib/i18n';
import { ERROR_TEXT, formErrors } from '../errors';
import { CONTENT_TEXT } from './texts';
import { useUnsaved } from './unsaved';

type Version<Values> = { values: Values; updatedAt: string };
const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export type Form<Values extends object> = {
  values: Values;
  isDirty: boolean;
  isSaving: boolean;
  submit: (event: FormEvent) => Promise<void>;
  set: <Name extends keyof Values>(name: Name, value: Values[Name]) => void;
  /** Texts below the fields, by their path. */
  errors: Record<string, string>;
  message: string | null;
  /** Offered after a conflict. */
  reload: (() => void) | null;
  /** Allows leaving without a question, for an entry that no longer exists. */
  release: () => void;
};

/**
 * A form for something that is stored with a version. It follows newer versions while nothing was
 * typed. After that it keeps the typed text, and the API refuses to overwrite what others changed.
 */
export function useEntityForm<Values extends object>(
  stored: Version<Values>,
  save: (values: Values, seenAt: string) => Promise<Version<Values>>,
  /** Said after saving. Content for the website mentions that it still has to be published. */
  savedText?: string,
): Form<Values> {
  const text = useText(CONTENT_TEXT);
  const errorText = useText(ERROR_TEXT);
  const [base, setBase] = useState(stored);
  const [values, setValues] = useState(stored.values);
  const [error, setError] = useState<unknown>(null);
  const [isSaving, setSaving] = useState(false);
  const isDirty = !isSame(values, base.values);
  const { release } = useUnsaved(isDirty);

  const load = (version: Version<Values>) => {
    setBase(version);
    setValues(version.values);
    setError(null);
  };
  if (stored.updatedAt > base.updatedAt) {
    // Shown, hidden or moved: the content is still the one that the person sees
    if (isSame(stored.values, base.values)) setBase(stored);
    else if (!isDirty && !isSaving) load(stored);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSaving) return;
    setSaving(true);
    // The fields are locked while saving, which takes the focus away
    const focused = document.activeElement;
    setError(null);
    try {
      const saved = await save(values, base.updatedAt);
      release();
      load(saved);
      toast(savedText ?? text.saved);
    } catch (problem) {
      setError(problem);
    } finally {
      setSaving(false);
      setTimeout(() => {
        const isLost = document.activeElement === document.body;
        if (isLost && focused instanceof HTMLElement && focused.isConnected) focused.focus();
      });
    }
  }

  const isConflict = error instanceof ApiError && error.code === 'conflict';
  const found = formErrors(error, errorText);
  const hasFields = Object.keys(found.fields).length > 0;
  return {
    values,
    isDirty,
    isSaving,
    submit,
    set: (name, value) => setValues((now) => ({ ...now, [name]: value })),
    errors: found.fields,
    message: isConflict ? errorText.changedByOther : hasFields ? errorText.checkFields : found.form,
    reload: isConflict ? () => load(stored) : null,
    release,
  };
}
