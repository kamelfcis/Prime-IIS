import { DEFAULT_LANGUAGE, directionOf, type Language } from '@prime/shared';
import { Direction, Tooltip } from 'radix-ui';
import { createContext, use, type ReactNode } from 'react';

const LABELS = {
  ar: {
    close: 'إغلاق',
    cancel: 'إلغاء',
    retry: 'أعد المحاولة',
    loading: 'جارٍ التحميل',
    previous: 'السابق',
    next: 'التالي',
    pages: 'الصفحات',
    pageOf: (page: number, total: number) => `صفحة ${page} من ${total}`,
    required: 'مطلوب',
    chooseImage: 'اختر صورة',
    noImages: 'لا توجد صور بعد',
    errorTitle: 'حدث خطأ',
    notifications: 'التنبيهات',
  },
  en: {
    close: 'Close',
    cancel: 'Cancel',
    retry: 'Try again',
    loading: 'Loading',
    previous: 'Previous',
    next: 'Next',
    pages: 'Pages',
    pageOf: (page: number, total: number) => `Page ${page} of ${total}`,
    required: 'Required',
    chooseImage: 'Choose an image',
    noImages: 'No images yet',
    errorTitle: 'Something went wrong',
    notifications: 'Notifications',
  },
} as const;

type UiLabels = (typeof LABELS)[Language];
const UiContext = createContext<Language>(DEFAULT_LANGUAGE);

/** Gives components their language and reading direction. Put one around each page. */
export function UiProvider({ language, children }: { language: Language; children: ReactNode }) {
  return (
    <UiContext value={language}>
      <Direction.Provider dir={directionOf(language)}>
        <Tooltip.Provider delayDuration={200}>{children}</Tooltip.Provider>
      </Direction.Provider>
    </UiContext>
  );
}

export const useUiLanguage = (): Language => use(UiContext);
export const useUiLabels = (): UiLabels => LABELS[use(UiContext)];
