import { Button, Field, Input } from '@prime/design-system';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { noAnswer, send } from '../lib/api';
import type { Texts } from '../lib/i18n';
import { ME_KEY } from '../lib/query-client';
import { ERROR_TEXT, formErrors } from './errors';
import { PasswordInput } from './PasswordInput';
import { useMe } from './session';
import { SignedOutLayout } from './SignedOutLayout';
import { useSignedOutLanguage } from './use-signed-out-language';

const TEXT: Texts<{
  title: string;
  body: string;
  email: string;
  password: string;
  submit: string;
  forgot: string;
}> = {
  ar: {
    title: 'تسجيل الدخول',
    body: 'للموظفين المصرّح لهم بس.',
    email: 'الإيميل',
    password: 'كلمة المرور',
    submit: 'دخول',
    forgot: 'نسيت كلمة المرور؟ اطلب من مالك النظام كلمة مؤقتة.',
  },
  en: {
    title: 'Sign in',
    body: 'For authorised staff only.',
    email: 'Email',
    password: 'Password',
    submit: 'Sign in',
    forgot: 'Forgot your password? Ask the system owner for a temporary one.',
  },
};

export function LoginScreen() {
  const [language, setLanguage] = useSignedOutLanguage();
  const text = TEXT[language];
  const client = useQueryClient();
  const location = useLocation();
  const me = useMe();
  const signIn = useMutation({
    mutationFn: (body: unknown) => send('POST', '/v1/auth/login', noAnswer, body),
    onSuccess: () => client.invalidateQueries({ queryKey: ME_KEY }),
  });
  const errors = formErrors(signIn.error, ERROR_TEXT[language]);

  if (me.data) {
    const { from } = (location.state ?? {}) as { from?: string };
    return <Navigate to={from ?? '/admin'} replace />;
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    signIn.mutate({ email: form.get('email'), password: form.get('password') });
  }

  return (
    <SignedOutLayout
      language={language}
      onLanguageChange={setLanguage}
      title={text.title}
      description={text.body}
    >
      <form noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Field label={text.email} error={errors.fields.email}>
          {(control) => <Input {...control} type="email" name="email" autoComplete="username" />}
        </Field>
        <Field label={text.password} error={errors.fields.password}>
          {(control) => (
            <PasswordInput {...control} name="password" autoComplete="current-password" />
          )}
        </Field>
        {errors.form && (
          <p role="alert" className="text-small font-medium text-destructive">
            {errors.form}
          </p>
        )}
        <Button type="submit" variant="primary" size="large" loading={signIn.isPending}>
          {text.submit}
        </Button>
        <p className="text-small text-muted-foreground">{text.forgot}</p>
      </form>
    </SignedOutLayout>
  );
}
