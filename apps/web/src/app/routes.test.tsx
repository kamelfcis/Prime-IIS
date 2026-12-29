import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { createQueryClient } from '../lib/query-client';
import { routes } from './routes';

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const html = document.documentElement;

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
