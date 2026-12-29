import type { SiteSnapshot } from '@prime/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetSite } from '../site/site-data';
import { site } from '../test/site';
import { routes } from './routes';

let answer: SiteSnapshot | Error = site;
let addresses: string[] = [];

beforeEach(() => {
  // The browser here has no layout, so there is nothing to scroll
  Element.prototype.scrollIntoView = () => {};
  answer = site;
  addresses = [];
  forgetSite();
  vi.stubGlobal('fetch', async (input: string) => {
    const { pathname, search, searchParams } = new URL(input);
    addresses.push(pathname + search);
    if (answer instanceof Error) throw answer;
    return Response.json({ ...answer, language: searchParams.get('language') });
  });
});
afterEach(() => vi.unstubAllGlobals());

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<RouterProvider router={router} />);
  return router;
}
const title = () => screen.findByRole('heading', { level: 1 });
const html = document.documentElement;

describe('website', () => {
  it('opens Arabic first', async () => {
    const router = open('/');
    expect(await title()).toHaveTextContent('The right part');
    expect(router.state.location.pathname).toBe('/ar');
    expect(addresses).toEqual(['/v1/site?language=ar']);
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
    expect(addresses).toEqual([]);
  });

  it('explains when the content does not arrive, and tries again', async () => {
    answer = new Error('offline');
    open('/en');
    expect(await title()).toHaveTextContent('The website could not be loaded');
    answer = site;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'The right part' })).toBeVisible();
  });

  it('shows template A for a template it does not know', async () => {
    answer = { ...site, template: 'z' } as unknown as SiteSnapshot;
    open('/en');
    expect(await title()).toHaveTextContent('The right part');
  });

  it('asks for a preview only of a known template', async () => {
    open('/en?template=b');
    await title();
    expect(screen.getByText('Template preview. Visitors do not see it.')).toBeVisible();
    expect(addresses).toEqual(['/v1/site/preview?language=en&template=b']);
  });

  it('ignores an unknown template in the address', async () => {
    open('/en?template=evil');
    await title();
    expect(addresses).toEqual(['/v1/site?language=en']);
  });

  it('removes hidden sections and every link to them', async () => {
    answer = { ...site, hiddenSections: ['brands', 'services'] };
    open('/en');
    await title();
    expect(screen.queryByRole('heading', { name: 'Brands' })).not.toBeInTheDocument();
    expect(document.querySelectorAll('a[href*="#brands"], a[href*="#services"]')).toHaveLength(0);
  });

  it('puts title, description and both languages into the head', async () => {
    open('/en');
    await title();
    expect(document.title).toBe('PRIME IIS | Parts');
    const href = (selector: string) => document.head.querySelector(selector)?.getAttribute('href');
    expect(href('link[rel=canonical]')).toBe('https://www.primeiis.com/en');
    expect(href('link[hreflang=ar]')).toBe('https://www.primeiis.com/ar');
  });
});

describe('quotation request', () => {
  const section = async () => {
    await title();
    const found = document.getElementById('quote');
    if (!found) throw new Error('No quotation section');
    return within(found);
  };

  it('asks for what is missing and never claims that it was sent', async () => {
    open('/en');
    const form = await section();
    await userEvent.click(form.getByRole('button', { name: 'Send request' }));
    expect(form.getByText('Enter the part number, the model or the fault.')).toBeVisible();
    expect(form.getByLabelText('Phone or WhatsApp')).toHaveFocus();
    expect(form.queryByRole('link', { name: 'Send on WhatsApp' })).not.toBeInTheDocument();
  });

  it('takes the part number from the first screen into a WhatsApp message', async () => {
    open('/en');
    const form = await section();
    await userEvent.type(screen.getByLabelText('Part number'), 'ACS550 & more');
    await userEvent.click(screen.getByRole('button', { name: 'Get a price' }));
    expect(form.getByLabelText('Part number, model or fault')).toHaveValue('ACS550 & more');
    await userEvent.type(form.getByLabelText('Phone or WhatsApp'), '01001234567');
    await userEvent.click(form.getByRole('button', { name: 'Send request' }));

    const link = new URL(
      form.getByRole('link', { name: 'Send on WhatsApp' }).getAttribute('href') ?? '',
    );
    expect(link.origin + link.pathname).toBe('https://wa.me/201003575885');
    expect(link.searchParams.get('text')).toContain('Part number, model or fault: ACS550 & more');

    // Going back keeps what was typed
    await userEvent.click(form.getByRole('button', { name: 'Change the request' }));
    expect(form.getByLabelText('Phone or WhatsApp')).toHaveValue('01001234567');
  });
});
