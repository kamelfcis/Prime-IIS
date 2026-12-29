import type { Texts } from '../lib/i18n';
import { useText } from '../lib/i18n';
import { SECTION_KEYS, SITE_TEXT } from '../site/texts';

const TEXT: Texts<{ title: string; body: string; section: string }> = {
  ar: {
    title: 'الموقع قيد الإنشاء',
    body: 'هذا هو إطار الموقع: الترويسة وقائمة الموبايل والتذييل. القوالب A وB وC تُضاف في المرحلة 06.',
    section: 'محتوى هذا القسم يأتي مع القوالب.',
  },
  en: {
    title: 'Website under construction',
    body: 'This is the frame of the website: header, mobile menu and footer. Templates A, B and C arrive in Phase 06.',
    section: 'The content of this section arrives with the templates.',
  },
};

export function HomePage() {
  const text = useText(TEXT);
  const site = useText(SITE_TEXT);
  return (
    <>
      <title>PRIME IIS</title>
      <section className="bg-muted">
        <div className="page-container py-20 xl:py-28">
          <h1 className="max-w-[14ch] text-hero-a leading-[1.06] font-bold">{text.title}</h1>
          <p className="mt-6 max-w-[56ch] text-lead">{text.body}</p>
        </div>
      </section>
      {SECTION_KEYS.map((key) => (
        <section key={key} id={key} className="border-b">
          <div className="page-container py-14">
            <h2 className="text-section leading-[1.1] font-bold">{site.sections[key]}</h2>
            <p className="mt-3 text-muted-foreground">{text.section}</p>
          </div>
        </section>
      ))}
      <section id="quote" className="on-dark bg-navy-900 text-foreground">
        <div className="page-container py-14">
          <h2 className="text-section leading-[1.1] font-bold">{site.quote}</h2>
          <p className="mt-3 text-navy-200">{text.section}</p>
        </div>
      </section>
    </>
  );
}
