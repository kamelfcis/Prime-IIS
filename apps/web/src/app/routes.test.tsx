import type { SiteSnapshot } from '@prime/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetSite } from '../site/site-data';
import { site } from '../test/site';
import { routes } from './routes';

let answer: SiteSnapshot | Response | Error = site;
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
    if (answer instanceof Response) return answer;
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

  it('shows the template of a preview link', async () => {
    open('/en?preview=b.1.x');
    await title();
    expect(screen.getByText('Preview. Visitors do not see it.')).toBeVisible();
    expect(addresses).toEqual(['/v1/site/preview?language=en&token=b.1.x']);
  });

  it('says why a preview does not open', async () => {
    answer = new Response(null, { status: 403 });
    open('/en?preview=b.1.x');
    expect(await screen.findByText(/preview link has expired/)).toBeVisible();
  });

  it('does not blame the account when the API has a fault', async () => {
    answer = new Response(null, { status: 500 });
    open('/en?preview=b.1.x');
    expect(await screen.findByText('Check your internet connection and try again.')).toBeVisible();
  });

  it('asks again for content that is older than half a minute', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    open('/en');
    await title();
    await userEvent.click(screen.getByRole('link', { name: 'العربية' }));
    await userEvent.click(await screen.findByRole('link', { name: 'English' }));
    expect(addresses).toHaveLength(2);
    now.mockReturnValue(1_031_000);
    await userEvent.click(screen.getByRole('link', { name: 'العربية' }));
    await vi.waitFor(() => expect(addresses).toHaveLength(3));
    now.mockRestore();
  });

  it('moves focus to the page after a language that had to load', async () => {
    open('/en');
    await title();
    await userEvent.click(screen.getByRole('link', { name: 'العربية' }));
    await screen.findByRole('link', { name: 'English' });
    expect(document.getElementById('content')).toHaveFocus();
  });

  it('keeps the supply texts away from another service', async () => {
    answer = { ...site, services: site.services.slice(1) };
    open('/en');
    await title();
    expect(screen.queryByText('Matched to your machine.')).not.toBeInTheDocument();
    expect(screen.getByText('We find the fault.')).toBeVisible();
  });

  it('keeps a preview, and only that, when the language changes', async () => {
    const router = open('/en?preview=b.1.x&utm_source=mail');
    await title();
    await userEvent.click(screen.getByRole('link', { name: 'العربية' }));
    await vi.waitFor(() => expect(router.state.location.search).toBe('?preview=b.1.x'));
  });

  it('removes hidden sections and every link to them', async () => {
    answer = { ...site, hiddenSections: ['brands', 'services', 'quote'] };
    open('/en');
    await title();
    expect(screen.queryByRole('heading', { name: 'Brands' })).not.toBeInTheDocument();
    expect(
      document.querySelectorAll('a[href*="#brands"], a[href*="#services"], a[href*="#quote"]'),
    ).toHaveLength(0);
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

  it('sends the request and names its number', async () => {
    const bodies: unknown[] = [];
    let answer = Response.json(
      { error: { code: 'validation_failed', fields: { email: 'invalid' } } },
      { status: 422 },
    );
    open('/en');
    const form = await section();
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return answer;
    });
    await userEvent.type(form.getByLabelText(/^Part number, model or fault/), 'ACS580');
    await userEvent.type(form.getByLabelText('Email'), 'a@b');
    const send = form.getByRole('button', { name: 'Send request' });
    await userEvent.click(send);
    expect(await form.findByText('Enter a valid email address.')).toBeVisible();
    expect(form.getByLabelText('Email')).toHaveFocus();

    answer = Response.json({ error: { code: 'x', fields: { company: 'x' } } }, { status: 422 });
    await userEvent.click(send);
    expect(await form.findByText(/It could not be sent/)).toBeVisible();

    answer = Response.json({ error: { code: 'too_many_attempts' } }, { status: 429 });
    await userEvent.click(send);
    expect(await form.findByText(/You sent several requests/)).toBeVisible();

    answer = Response.json({ reference: 'REQ-2026-007' }, { status: 201 });
    await userEvent.click(send);
    expect(await form.findByText('We have your request, number REQ-2026-007')).toBeVisible();
    expect(form.queryByRole('button', { name: 'Send request' })).not.toBeInTheDocument();
    expect(bodies.at(-1)).toMatchObject({
      need: 'part',
      message: 'ACS580',
      email: 'a@b',
      language: 'en',
      template: 'a',
      homepage: '',
    });
  });

  it('asks for what is missing and never claims that it was sent', async () => {
    open('/en');
    const form = await section();
    await userEvent.click(form.getByRole('button', { name: 'Send request' }));
    expect(form.getByText('Enter the part number, the model or the fault.')).toBeVisible();
    expect(form.getByLabelText('Phone or WhatsApp')).toHaveFocus();
    expect(form.queryByRole('link', { name: 'Send on WhatsApp' })).not.toBeInTheDocument();
  });

  it('offers a ready WhatsApp message with the part number when the server is down', async () => {
    open('/en');
    const form = await section();
    await userEvent.type(screen.getByLabelText('Part number'), 'ACS550 & more');
    await userEvent.click(screen.getByRole('button', { name: 'Get a price' }));
    expect(form.getByLabelText(/^Part number, model or fault/)).toHaveValue('ACS550 & more');
    await userEvent.type(form.getByLabelText('Phone or WhatsApp'), '01001234567');
    await userEvent.click(form.getByRole('button', { name: 'Send request' }));

    expect(await form.findByText(/cannot send right now/)).toBeVisible();
    const link = new URL(
      (await form.findByRole('link', { name: 'Send on WhatsApp' })).getAttribute('href') ?? '',
    );
    expect(link.origin + link.pathname).toBe('https://wa.me/201003575885');
    expect(link.searchParams.get('text')).toContain('Part number, model or fault: ACS550 & more');

    // Another part opens the form again and keeps what else was typed
    await userEvent.clear(screen.getByLabelText('Part number'));
    await userEvent.type(screen.getByLabelText('Part number'), 'S7-1200');
    await userEvent.click(screen.getByRole('button', { name: 'Get a price' }));
    expect(form.queryByRole('link', { name: 'Send on WhatsApp' })).not.toBeInTheDocument();
    expect(form.getByLabelText('Phone or WhatsApp')).toHaveValue('01001234567');
  });

  it('refuses an email address that cannot exist', async () => {
    open('/en');
    await title();
    await userEvent.type(screen.getByLabelText(/^Work email/), 'person@@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Request profile' }));
    expect(screen.getByText('Enter a valid email address.')).toBeVisible();
  });

  it('sends the request for the profile, and offers WhatsApp when the server is down', async () => {
    open('/en');
    await title();
    await userEvent.type(screen.getByLabelText(/^Work email/), 'buyer@example.com');
    answer = new Error('down');
    await userEvent.click(screen.getByRole('button', { name: 'Request profile' }));
    const link = await screen.findByRole('link', { name: 'Send on WhatsApp' });
    expect(decodeURIComponent(link.getAttribute('href') ?? '')).toContain('buyer@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Change the request' }));
    answer = Response.json({ reference: 'OK' }, { status: 201 });
    await userEvent.click(screen.getByRole('button', { name: 'Request profile' }));
    expect(await screen.findByText('We have your request')).toBeVisible();
    expect(addresses.at(-1)).toBe('/v1/profile-requests');
  });
});

describe('the page behind a link from an email', () => {
  it('asks for the file only after a click, and says when the link has ended', async () => {
    open('/document/key?lang=en');
    const button = await screen.findByRole('button', { name: 'Download the file' });
    expect(addresses).toEqual([]);
    answer = new Error('down');
    await userEvent.click(button);
    expect(await screen.findByText(/could not be opened/)).toBeVisible();
    answer = Response.json({}, { status: 404 });
    await userEvent.click(button);
    expect(await screen.findByText('This link has ended')).toBeVisible();
    expect(addresses).toEqual(['/v1/documents/open/key', '/v1/documents/open/key']);
  });
});
