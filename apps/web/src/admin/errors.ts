import { ApiError } from '../lib/api';
import type { Texts } from '../lib/i18n';

const ar = {
  notSaved: 'التغيير ما اتحفظش. جرّب تاني.',
  unreachable: 'تعذّر الوصول إلى الـ API',
  failed: 'حصل خطأ. جرّب تاني.',
  unavailable: 'الخدمة دي مش متاحة على السيرفر دلوقتي.',
  changedByOther: 'حد تاني عدّل ده وإنت فاتحه. حمّل النسخة الجديدة وعدّل عليها.',
  checkFields: 'راجع الخانات المكتوب تحتها ملاحظة.',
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
    too_many: 'العدد أكبر من المسموح.',
    invalid_url: 'اكتب الرابط كامل، ويبدأ بـ https://',
    invalid_phone: 'اكتب الرقم بكود الدولة، زي \u2066+20 100 000 0000\u2069.',
    invalid_number: 'اكتب رقم من 0 إلى 100.',
    permission_needed: 'اكتب اللوجو جاي منين، وهل معاك إذن صاحب الماركة.',
    missing: 'الاختيار ده اتمسح. اختار غيره.',
    name_taken: 'الاسم ده موجود بالفعل.',
    invalid_amount: 'اكتب رقم زي 1500 أو 1,500.50.',
    invalid_date: 'اكتب تاريخ صحيح.',
    date_passed: 'التاريخ ده فات.',
    no_items: 'ضيف بند واحد على الأقل.',
    total_too_large: 'الإجمالي أكبر من المسموح.',
    placeholder: 'فيه خانة بين أقواس [ ] لسه مكتوبتش. اكتبها أو اخفي الصفحة.',
    picture_missing: 'فيه صورة اتمسحت من مكتبة الصور. اختار غيرها.',
    no_profile: 'مفيش نسخة معتمدة من البروفايل باللغة دي. اعتمد واحدة الأول.',
    ended: 'العرض ده خلص، ومش هينفع يتبعت.',
    no_email: 'العميل ما سابش إيميل.',
  } as Record<string, string>,
};

export const ERROR_TEXT: Texts<typeof ar> = {
  ar,
  en: {
    notSaved: 'The change was not saved. Try again.',
    unreachable: 'The API cannot be reached',
    failed: 'Something went wrong. Try again.',
    unavailable: 'This is not available on the server at the moment.',
    changedByOther:
      'Someone else changed this while you had it open. Load the new version and edit that.',
    checkFields: 'Check the fields with a note below them.',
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
      too_many: 'There are more than allowed.',
      invalid_url: 'Enter the whole link, starting with https://',
      invalid_phone: 'Enter the number with its country code, like +20 100 000 0000.',
      invalid_number: 'Enter a number from 0 to 100.',
      permission_needed: 'Note where the logo comes from, and whether the brand owner allows it.',
      missing: 'This was deleted. Choose another one.',
      name_taken: 'This name already exists.',
      invalid_amount: 'Enter a number like 1500 or 1,500.50.',
      invalid_date: 'Enter a valid date.',
      date_passed: 'This date has passed.',
      no_items: 'Add at least one item.',
      total_too_large: 'The total is larger than allowed.',
      placeholder: 'A field in [brackets] is not written yet. Write it, or hide the page.',
      picture_missing: 'A picture was deleted from the library. Choose another one.',
      no_profile: 'No version of the profile is approved in this language. Approve one first.',
      ended: 'This offer has ended and cannot be sent.',
      no_email: 'The customer left no email.',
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
    unavailable: text.unavailable,
  };
  return { fields, form: messages[error.code] ?? text.failed };
}
