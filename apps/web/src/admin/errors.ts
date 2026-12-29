import { ApiError } from '../lib/api';
import type { Texts } from '../lib/i18n';

const ar = {
  notSaved: 'التغيير ما اتحفظش. جرّب تاني.',
  unreachable: 'تعذّر الوصول إلى الـ API',
  failed: 'حصل خطأ. جرّب تاني.',
  wrongCredentials: 'الإيميل أو كلمة المرور غير صحيحة.',
  tooMany: (minutes: number) =>
    `محاولات كتير. استنى ${minutes === 1 ? 'دقيقة' : minutes === 2 ? 'دقيقتين' : `${minutes} ${minutes <= 10 ? 'دقايق' : 'دقيقة'}`} وجرّب تاني.`,
  fields: {
    required: 'الحقل ده مطلوب.',
    invalid: 'اكتب إيميل صحيح.',
    too_short: 'قصيرة. اكتب 12 حرف على الأقل.',
    too_long: 'طويلة زيادة.',
    too_common: 'سهلة التخمين. جرّب كام كلمة مالهمش علاقة ببعض.',
    same: 'اختار كلمة مرور غير الحالية.',
    wrong: 'كلمة المرور الحالية غير صحيحة.',
    taken: 'الإيميل ده له حساب بالفعل.',
  } as Record<string, string>,
};

export const ERROR_TEXT: Texts<typeof ar> = {
  ar,
  en: {
    notSaved: 'The change was not saved. Try again.',
    unreachable: 'The API cannot be reached',
    failed: 'Something went wrong. Try again.',
    wrongCredentials: 'The email or password is wrong.',
    tooMany: (minutes) =>
      `Too many attempts. Wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.`,
    fields: {
      required: 'This field is required.',
      invalid: 'Enter a valid email address.',
      too_short: 'Too short. Use at least 12 characters.',
      too_long: 'Too long.',
      too_common: 'Easy to guess. Try a few words that have nothing to do with each other.',
      same: 'Choose a password that differs from the current one.',
      wrong: 'The current password is wrong.',
      taken: 'This email already has an account.',
    },
  },
};

type FormErrors = { fields: Record<string, string>; form: string | null };

/** Turns an API error into texts for a form. Wrong fields get theirs below the field. */
export function formErrors(error: unknown, text: typeof ar): FormErrors {
  if (!error) return { fields: {}, form: null };
  if (!(error instanceof ApiError)) return { fields: {}, form: text.failed };
  const fields = Object.fromEntries(
    Object.entries(error.fields).map(([name, code]) => [name, text.fields[code] ?? text.failed]),
  );
  if (Object.keys(fields).length) return { fields, form: null };
  const messages: Partial<Record<ApiError['code'], string>> = {
    invalid_credentials: text.wrongCredentials,
    too_many_attempts: text.tooMany(Math.ceil((error.retryAfterSeconds ?? 60) / 60)),
    unreachable: text.unreachable,
  };
  return { fields, form: messages[error.code] ?? text.failed };
}
