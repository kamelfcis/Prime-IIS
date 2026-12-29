export function ErrorPage() {
  return (
    <main className="mx-auto max-w-3xl p-6">
      <title>PRIME IIS</title>
      <h1 className="text-3xl font-bold">حدث خطأ غير متوقع</h1>
      <p lang="en" dir="ltr" className="mt-3">
        Something went wrong.
      </p>
      <button
        type="button"
        className="mt-3 border px-4 py-3"
        onClick={() => window.location.reload()}
      >
        أعد تحميل الصفحة <span lang="en">/ Reload</span>
      </button>
    </main>
  );
}
