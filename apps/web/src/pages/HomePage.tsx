import { useLanguage } from '../lib/language';

const TEXT = {
  ar: { title: 'الموقع قيد الإنشاء', body: 'القوالب A وB وC تُضاف في المرحلة 06.' },
  en: { title: 'Website under construction', body: 'Templates A, B and C arrive in Phase 06.' },
};

export function HomePage() {
  const text = TEXT[useLanguage()];
  return (
    <main className="mx-auto max-w-3xl p-6">
      <title>PRIME IIS</title>
      <h1 className="text-3xl font-bold">{text.title}</h1>
      <p className="mt-3">{text.body}</p>
    </main>
  );
}
