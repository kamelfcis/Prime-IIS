import { Button, Field } from '@prime/design-system';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { noAnswer, send } from '../lib/api';
import { useText, type Texts } from '../lib/i18n';
import { ME_KEY } from '../lib/query-client';
import { ERROR_TEXT, formErrors } from './errors';
import { PasswordInput } from './PasswordInput';
import { useSession } from './session';

const TEXT: Texts<{
  current: string;
  temporary: string;
  next: string;
  hint: string;
  save: string;
}> = {
  ar: {
    current: 'كلمة المرور الحالية',
    temporary: 'كلمة المرور المؤقتة',
    next: 'كلمة المرور الجديدة',
    hint: '12 حرف على الأقل. كام كلمة ورا بعض أسهل في الحفظ وأصعب في التخمين.',
    save: 'غيّر كلمة المرور',
  },
  en: {
    current: 'Current password',
    temporary: 'Temporary password',
    next: 'New password',
    hint: 'At least 12 characters. A few words in a row are easy to remember and hard to guess.',
    save: 'Change password',
  },
};

export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const text = useText(TEXT);
  const { email, mustChangePassword } = useSession();
  const client = useQueryClient();
  const [formKey, setFormKey] = useState(0);
  const change = useMutation({
    mutationFn: (body: unknown) => send('POST', '/v1/auth/password', noAnswer, body),
    onSuccess: () => {
      setFormKey((key) => key + 1);
      onDone?.();
      return client.invalidateQueries({ queryKey: ME_KEY });
    },
  });
  const errors = formErrors(change.error, useText(ERROR_TEXT));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    change.mutate({
      currentPassword: form.get('currentPassword'),
      newPassword: form.get('newPassword'),
    });
  }

  return (
    <form key={formKey} noValidate onSubmit={submit} className="flex flex-col gap-5">
      {/* Tells password managers which account this is */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field
        label={mustChangePassword ? text.temporary : text.current}
        error={errors.fields.currentPassword}
      >
        {(control) => (
          <PasswordInput {...control} name="currentPassword" autoComplete="current-password" />
        )}
      </Field>
      <Field label={text.next} hint={text.hint} error={errors.fields.newPassword}>
        {(control) => <PasswordInput {...control} name="newPassword" autoComplete="new-password" />}
      </Field>
      {errors.form && (
        <p role="alert" className="text-small font-medium text-destructive">
          {errors.form}
        </p>
      )}
      <Button type="submit" variant="primary" loading={change.isPending} className="self-start">
        {text.save}
      </Button>
    </form>
  );
}
