import { Button } from '@prime/design-system';

/** Shown when a page crashes. It works without the language settings, so it says both. */
export function ErrorPage() {
  return (
    <main className="page-container py-20">
      <title>PRIME IIS</title>
      <h1 className="text-h2 font-bold">حدث خطأ غير متوقع</h1>
      <p lang="en" dir="ltr" className="mt-3 text-start text-lead">
        Something went wrong.
      </p>
      <Button
        variant="primary"
        size="large"
        className="mt-8"
        onClick={() => window.location.reload()}
      >
        أعد تحميل الصفحة <span lang="en">/ Reload</span>
      </Button>
    </main>
  );
}
