import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { routes } from './routes';

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const html = document.documentElement;

describe('routes', () => {
  it('opens Arabic first', async () => {
    const router = open('/');
    expect(await screen.findByRole('heading', { name: 'الموقع قيد الإنشاء' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/ar');
    expect(html).toHaveAttribute('dir', 'rtl');
    expect(html).toHaveAttribute('lang', 'ar');
  });

  it('switches language on the same page', async () => {
    const router = open('/ar/some/page');
    fireEvent.click(await screen.findByRole('link', { name: 'English' }));
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/en/some/page');
    expect(html).toHaveAttribute('dir', 'ltr');
  });

  it('does not treat an unknown language as a page', async () => {
    html.lang = 'en';
    html.dir = 'ltr';
    open('/fr');
    expect(await screen.findByRole('heading', { name: 'الصفحة غير موجودة' })).toBeVisible();
    expect(html).toHaveAttribute('lang', 'ar');
    expect(html).toHaveAttribute('dir', 'rtl');
  });

  it('shows the API version on the dashboard', async () => {
    const answer = { status: 'ok', version: '9.9.9', uptimeSeconds: 1 };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(answer)),
    );
    open('/admin');
    expect(await screen.findByText(/9\.9\.9/)).toBeVisible();
  });

  it('says so when the API is down, and tries again on request', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('failed'));
    vi.stubGlobal('fetch', fetch);
    open('/admin');
    fireEvent.click(await screen.findByRole('button', { name: 'أعد المحاولة' }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });
});
