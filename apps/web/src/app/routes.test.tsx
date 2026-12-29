import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ADMIN_SCREENS } from '../admin/navigation';
import { setWindowWidth } from '../test/setup';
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
const apiAnswers = (body: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json(body)),
  );

describe('website', () => {
  it('opens Arabic first', async () => {
    const router = open('/');
    expect(await screen.findByRole('heading', { name: 'الموقع قيد الإنشاء' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/ar');
    expect(html).toHaveAttribute('dir', 'rtl');
    expect(html).toHaveAttribute('lang', 'ar');
    expect(html).toHaveAttribute('data-surface', 'site');
  });

  it('switches language on the same page', async () => {
    const router = open('/ar/some/page');
    await userEvent.click(await screen.findByRole('link', { name: 'English' }));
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
});

describe('dashboard', () => {
  it('shows the API version', async () => {
    apiAnswers({ status: 'ok', version: '9.9.9', uptimeSeconds: 1 });
    open('/admin');
    expect(await screen.findByText(/9\.9\.9/)).toBeVisible();
    expect(html).toHaveAttribute('data-surface', 'dashboard');
  });

  it('says so when the API is down, and tries again on request', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('failed'));
    vi.stubGlobal('fetch', fetch);
    open('/admin');
    await userEvent.click(await screen.findByRole('button', { name: 'أعد المحاولة' }));
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });

  it('remembers language and sidebar', async () => {
    open('/admin/services');
    await userEvent.click(await screen.findByRole('button', { name: 'English' }));
    await userEvent.click(screen.getByRole('button', { name: 'Collapse menu' }));
    document.body.replaceChildren();

    open('/admin/services');
    expect(await screen.findByRole('heading', { name: 'Services' })).toBeVisible();
    const toggle = screen.getByRole('button', { name: 'Expand menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Icons only, but every link keeps its name
    const menu = screen.getByRole('navigation', { name: 'Dashboard' });
    expect(within(menu).getAllByRole('link')).toHaveLength(ADMIN_SCREENS.length);
    expect(within(menu).getByRole('link', { name: 'Services' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('ignores a damaged stored choice', async () => {
    window.localStorage.setItem('prime-admin-language', 'fr');
    open('/admin/services');
    expect(await screen.findByRole('heading', { name: 'الخدمات' })).toBeVisible();
  });

  it('uses a drawer on phones and closes it after a choice', async () => {
    setWindowWidth(390);
    const router = open('/admin/services');
    await userEvent.click(await screen.findByRole('button', { name: 'القائمة' }));
    const drawer = await screen.findByRole('dialog');
    await userEvent.click(within(drawer).getByRole('link', { name: 'الماركات' }));
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/admin/brands');
  });

  it('has a page for an unknown screen', async () => {
    open('/admin/nothing');
    expect(await screen.findByRole('heading', { name: 'الشاشة غير موجودة' })).toBeVisible();
  });

  it.each(ADMIN_SCREENS)('/admin/$path opens', async ({ path, label }) => {
    apiAnswers({ status: 'ok', version: '1', uptimeSeconds: 1 });
    open(`/admin/${path}`);
    expect(await screen.findByRole('heading', { level: 1, name: label.ar })).toBeVisible();
  });
});
