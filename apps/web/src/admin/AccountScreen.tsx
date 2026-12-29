import { Card, CardBody, CardHeader, toast } from '@prime/design-system';
import { ROLES } from '@prime/shared';
import { useText, type Texts } from '../lib/i18n';
import { PageHeader } from './PageHeader';
import { PasswordForm } from './PasswordForm';
import { useSession } from './session';

const TEXT: Texts<{
  title: string;
  name: string;
  email: string;
  role: string;
  password: string;
  others: string;
  done: string;
}> = {
  ar: {
    title: 'حسابي',
    name: 'الاسم',
    email: 'الإيميل',
    role: 'الدور',
    password: 'كلمة المرور',
    others: 'تغيير كلمة المرور بيخرّجك من كل الأجهزة التانية.',
    done: 'كلمة المرور اتغيرت',
  },
  en: {
    title: 'My account',
    name: 'Name',
    email: 'Email',
    role: 'Role',
    password: 'Password',
    others: 'Changing the password signs you out on every other device.',
    done: 'The password was changed',
  },
};

export function AccountScreen() {
  const text = useText(TEXT);
  const { name, email, role, language } = useSession();
  const details = [
    [text.name, name],
    [text.email, <bdi key="email">{email}</bdi>],
    [text.role, ROLES[role][language === 'ar' ? 'nameAr' : 'nameEn']],
  ] as const;
  return (
    <>
      <PageHeader title={text.title} />
      <Card className="max-w-160">
        <CardBody>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-3">
            {details.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
      <Card className="max-w-160">
        <CardHeader title={text.password} />
        <CardBody>
          <p className="mb-5 text-muted-foreground">{text.others}</p>
          <PasswordForm onDone={() => toast(text.done)} />
        </CardBody>
      </Card>
    </>
  );
}
