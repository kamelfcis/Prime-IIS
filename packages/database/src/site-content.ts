import type { Language, presentationSchemas, TemplateId } from '@prime/shared';
import type { z } from 'zod';

// The approved texts of the three designs, word for word. The client still has to confirm them (M3).

type Presentations = { [Id in TemplateId]: z.input<(typeof presentationSchemas)[Id]> };
type Pair = Record<Language, string>;

const FRAMES = Array.from({ length: 24 }, (_, n) => `motor-frame-${String(n).padStart(2, '0')}`);

export const PRESENTATIONS: Presentations = {
  a: {
    pictures: { hero: 'picture-motor-light' },
    en: {
      heroTitle: 'The right electrical part for your line',
      heroBody:
        'PRIME IIS supplies motors, drives, PLCs and breakers to factories, and repairs the ones you already run.',
      partLabel: 'Start with a part number or model',
      partButton: 'Get a price',
      profileLink: 'Or request the company profile',
      productsTitle: 'What we supply',
      productsBody:
        'Categories, not a fixed stock list. Ask for any model and we confirm availability.',
      servicesTitle: 'Supply and repair, from one team',
      supplyBody:
        'From a single breaker to a complete drive, matched to your machine before it is quoted.',
      supplyPoints: [
        'PLCs and automation components',
        'Drives and electrical motors',
        'Circuit breakers and control gear',
      ],
      repairTitle: 'Maintenance and repair',
      repairBody: 'We find the fault, explain it in plain words, and repair what can be repaired.',
      brandsTitle: 'Brands we supply and service',
      supportTitle: 'Technical support when you ask for it',
    },
    ar: {
      heroTitle: 'القطعة الكهربائية المناسبة لخط إنتاجك',
      heroBody:
        'تورّد PRIME IIS المحركات ومغيرات السرعة وأجهزة PLC والقواطع للمصانع، وتصلح المعدات العاملة لديك.',
      partLabel: 'ابدأ برقم القطعة أو الموديل',
      partButton: 'اطلب السعر',
      profileLink: 'أو اطلب ملف الشركة',
      productsTitle: 'ماذا نورّد',
      productsBody: 'فئات وليست قائمة مخزون ثابتة. اسأل عن أي موديل ونؤكد لك التوفر.',
      servicesTitle: 'توريد وإصلاح من فريق واحد',
      supplyBody: 'من قاطع واحد إلى مغير سرعة كامل، نطابقه مع ماكينتك قبل التسعير.',
      supplyPoints: [
        'أجهزة PLC ومكونات الأتمتة',
        'مغيرات السرعة والمحركات',
        'القواطع ومعدات التحكم',
      ],
      repairTitle: 'الصيانة والإصلاح',
      repairBody: 'نحدد العطل ونشرحه بوضوح ونصلح ما يمكن إصلاحه.',
      brandsTitle: 'ماركات نورّدها ونقوم بصيانتها',
      supportTitle: 'دعم فني عند الطلب',
    },
  },
  b: {
    pictures: {
      hero: 'picture-motor-exploded',
      repair: 'picture-winding',
      // The dark version suits this template better than the shared picture
      'category-variable-frequency-drives': 'picture-drives-dark',
    },
    frames: FRAMES,
    en: {
      heroTitle: 'Every part of the machine, supplied or repaired',
      heroBody: 'Industrial motors, drives, PLCs and electrical parts for factories.',
      profileButton: 'Company profile',
      dragLabel: 'Drag to take the motor apart',
      parts: [
        {
          name: 'Fan and cowl',
          body: 'Moves air over the fins. A cracked fan or blocked cowl makes the motor run hot.',
          action: 'We supply fans and cowls.',
        },
        {
          name: 'Housing',
          body: 'Holds the stator and carries heat away. The nameplate sits here.',
          action: 'We read the nameplate to match a replacement.',
        },
        {
          name: 'Stator windings',
          body: 'Copper coils that create the rotating field. Heat, moisture and overload break down the insulation.',
          action: 'We test and repair windings.',
        },
        {
          name: 'Rotor',
          body: 'Turns inside the field and drives the shaft. Imbalance shows up as vibration.',
          action: 'We check it during motor maintenance.',
        },
        {
          name: 'Bearings',
          body: 'Carry the shaft at both ends. They wear first, and noise is the early sign.',
          action: 'We supply and replace bearings.',
        },
      ],
      statementTitle: 'One small part can stop a whole line',
      statementBody:
        'A bearing, a drive board, a breaker. We help maintenance teams find the part that failed, then supply it or repair it.',
      statementNote: 'PRIME IIS works directly with factories, on site and by consultation.',
      productsTitle: 'Supply and repair',
      repairTitle: 'Motor and drive repair',
      repairBody: 'Inspection, quotation, repair and test',
      brandsTitle: 'Equipment brands',
      supportTitle: 'Engineers on request',
    },
    ar: {
      heroTitle: 'كل جزء في الماكينة، نورّده أو نصلحه',
      heroBody: 'محركات صناعية ومغيرات سرعة وأجهزة PLC وقطع كهربائية للمصانع.',
      profileButton: 'ملف الشركة',
      dragLabel: 'اسحب لتفكيك المحرك',
      parts: [
        {
          name: 'المروحة والغطاء',
          body: 'تدفع الهواء فوق الزعانف. كسر المروحة أو انسداد الغطاء يرفع حرارة المحرك.',
          action: 'نورّد المراوح والأغطية.',
        },
        {
          name: 'الهيكل',
          body: 'يحمل العضو الثابت ويطرد الحرارة، وعليه لوحة البيانات.',
          action: 'نقرأ لوحة البيانات لمطابقة البديل.',
        },
        {
          name: 'ملفات العضو الثابت',
          body: 'ملفات نحاسية تولّد المجال الدوار. الحرارة والرطوبة والحمل الزائد تتلف العزل.',
          action: 'نختبر الملفات ونصلحها.',
        },
        {
          name: 'العضو الدوار',
          body: 'يدور داخل المجال ويحرك العمود. عدم الاتزان يظهر كاهتزاز.',
          action: 'نفحصه ضمن صيانة المحرك.',
        },
        {
          name: 'الرولمان بلي',
          body: 'تحمل العمود من الطرفين. هي أول ما يتآكل، والصوت أول علامة.',
          action: 'نورّد الرولمان بلي ونغيّره.',
        },
      ],
      statementTitle: 'قطعة صغيرة قد توقف خط إنتاج كاملًا',
      statementBody:
        'رولمان بلي أو كارت مغير سرعة أو قاطع. نساعد فرق الصيانة في تحديد القطعة التالفة ثم نورّدها أو نصلحها.',
      statementNote: 'تتعامل PRIME IIS مع المصانع مباشرة، في الموقع وبالاستشارة.',
      productsTitle: 'التوريد والإصلاح',
      repairTitle: 'إصلاح المحركات ومغيرات السرعة',
      repairBody: 'فحص وعرض سعر وإصلاح واختبار',
      brandsTitle: 'ماركات المعدات',
      supportTitle: 'مهندسون عند الطلب',
    },
  },
  c: {
    en: {
      heroTitle: 'Control the speed. Keep the line running.',
      heroBody:
        'PRIME IIS supplies and repairs the drives, motors, PLCs and electrical parts that factories depend on.',
      profileButton: 'Get the company profile',
      dragLabel: 'Drag to change the drive frequency',
      outputLabel: 'Drive output',
      speedLabel: 'Synchronous speed, 4-pole motor',
      productsTitle: 'Find your equipment',
      productsBody: 'Choose a category to see what we supply and what to send us.',
      needsTitle: 'To quote it, we need',
      servicesTitle: 'Services at a glance',
      servicesNote:
        'Services on request are confirmed for each job, depending on scope and engineer availability.',
      processTitle: 'How a request moves',
      processBody: 'The same four steps for a part or a repair.',
      steps: [
        'You send the nameplate photo or the fault',
        'We check the match, or inspect the equipment',
        'You receive a quotation with the lead time',
        'We deliver, or repair and test',
      ],
      brandsTitle: 'Brands in our supply scope',
    },
    ar: {
      heroTitle: 'تحكّم في السرعة وحافظ على الإنتاج',
      heroBody:
        'تورّد PRIME IIS وتصلح مغيرات السرعة والمحركات وأجهزة PLC والقطع الكهربائية التي تعتمد عليها المصانع.',
      profileButton: 'اطلب ملف الشركة',
      dragLabel: 'اسحب لتغيير تردد مغير السرعة',
      outputLabel: 'خرج المغير',
      speedLabel: 'السرعة التزامنية لمحرك 4 أقطاب',
      productsTitle: 'ابحث عن معدتك',
      productsBody: 'اختر الفئة لتعرف ما نورّده وما نحتاجه منك.',
      needsTitle: 'لتسعيرها نحتاج',
      servicesTitle: 'الخدمات في لمحة',
      servicesNote: 'تُؤكَّد الخدمات عند الطلب لكل حالة حسب نطاق العمل وتوفر المهندسين.',
      processTitle: 'كيف يسير طلبك',
      processBody: 'أربع خطوات واحدة للقطعة أو الإصلاح.',
      steps: [
        'ترسل صورة لوحة البيانات أو وصف العطل',
        'نتأكد من المطابقة أو نفحص المعدة',
        'تستلم عرض سعر يوضح مدة التوريد',
        'نورّد القطعة أو نصلح ونختبر',
      ],
      brandsTitle: 'ماركات ضمن نطاق التوريد',
    },
  },
};

/** Texts that all three designs share, as "section.field". */
export const SHARED_TEXTS: Record<string, Pair> = {
  'brands.notice': {
    en: 'Brand names and logos belong to their owners. They describe equipment we supply or service, and do not indicate an authorised distributor agreement.',
    ar: 'أسماء الماركات وشعاراتها مملوكة لأصحابها، وتصف المعدات التي نورّدها أو نقوم بصيانتها، ولا تعني وجود وكالة معتمدة.',
  },
  'support.body': {
    en: 'These services are confirmed case by case, depending on scope and engineer availability.',
    ar: 'تُؤكَّد هذه الخدمات لكل حالة حسب نطاق العمل وتوفر المهندسين.',
  },
  'quote.title': {
    en: 'Send us the nameplate. We will price it.',
    ar: 'أرسل لوحة البيانات ونسعّر لك.',
  },
  'quote.body': {
    en: 'Tell us the part or the fault. A photo of the nameplate is the quickest way to an accurate quotation.',
    ar: 'اكتب لنا القطعة أو العطل. صورة لوحة البيانات هي أسرع طريق لعرض سعر دقيق.',
  },
  'profile.title': { en: 'Request the company profile', ar: 'اطلب ملف الشركة' },
  'profile.body': {
    en: 'Leave your work email. We review each request and send the profile to you.',
    ar: 'اترك بريد العمل، ونراجع كل طلب ثم نرسل لك الملف.',
  },
  'footer.tagline': {
    en: 'Industrial electrical solutions for factories',
    ar: 'حلول كهربائية صناعية للمصانع',
  },
};

/** From the approved company profile, pages 3 and 4. */
export const ABOUT_TEXTS: Record<'overview' | 'mission' | 'vision', Pair> = {
  overview: {
    en: 'PRIME IIS supplies industrial electrical equipment and spare parts, and maintains and repairs motors and drives. We work directly with factories, from the first technical question to a quotation written for the job.',
    ar: 'تورّد PRIME IIS المعدات الكهربائية الصناعية وقطع الغيار، وتقدم صيانة وإصلاح المحركات ومغيرات السرعة. نتعامل مع المصانع مباشرة، من أول سؤال فني حتى عرض سعر معدّ خصيصًا للطلب.',
  },
  mission: {
    en: 'Give factories the right electrical part, and a repair they can rely on, with clear technical advice.',
    ar: 'أن نوفر للمصانع القطعة الكهربائية المناسبة وإصلاحًا يُعتمد عليه، مع مشورة فنية واضحة.',
  },
  vision: {
    en: 'To be the electrical partner that factory maintenance teams call first.',
    ar: 'أن نكون الشريك الكهربائي الذي تتصل به فرق الصيانة أولًا.',
  },
};

/** For search engines: what people look for comes first, the name of the company last. */
export const HOME_SEO: Record<Language, { title: string; description: string }> = {
  en: {
    title: 'Motor, VFD and PLC supply and repair in Egypt | PRIME IIS',
    description:
      'PRIME IIS supplies factories in Egypt with electrical motors, VFDs, PLCs, breakers and spare parts, repairs motors and drives, and offers annual maintenance contracts.',
  },
  ar: {
    title: 'توريد وصيانة المحركات ومغيرات السرعة وPLC في مصر | PRIME IIS',
    description:
      'تورّد PRIME IIS للمصانع في مصر المحركات الكهربائية ومغيرات السرعة VFD وأجهزة PLC والقواطع وقطع الغيار، وتصلح المحركات والمغيرات، وتقدّم عقود صيانة سنوية. اطلب عرض سعر.',
  },
};
