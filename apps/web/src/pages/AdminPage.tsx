import { healthSchema } from '@prime/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export function AdminPage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => api('/health', healthSchema, { signal }),
    retry: false,
  });

  return (
    <main className="mx-auto max-w-3xl p-6">
      <title>PRIME IIS dashboard</title>
      <h1 className="text-3xl font-bold">لوحة التحكم قيد الإنشاء</h1>
      <p className="mt-3">تسجيل الدخول يُضاف في المرحلة 04.</p>
      <p className="mt-6" role="status">
        {health.isPending && 'جارٍ فحص الاتصال بالـ API…'}
        {health.isSuccess && `الـ API يعمل، إصدار ${health.data.version}`}
        {health.isError && 'تعذّر الوصول إلى الـ API'}
      </p>
      {health.isError && (
        <button
          type="button"
          className="mt-3 border px-4 py-3"
          onClick={() => void health.refetch()}
        >
          أعد المحاولة
        </button>
      )}
    </main>
  );
}
