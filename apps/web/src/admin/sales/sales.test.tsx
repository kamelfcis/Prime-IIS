import { PERMISSION_KEYS, quotationInputSchema, totalsOf, type QuotationForm } from '@prime/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';

const user = userEvent.setup({ delay: null });
const TIME = (second: number) => new Date(Date.UTC(2026, 11, 30, 0, 0, second)).toISOString();
const refuse = (status: number, code: string, fields?: object) =>
  Response.json({ error: { code, message: 'x', requestId: 'r', fields } }, { status });

type Call = { name: string; body: Record<string, unknown> };
let calls: Call[];
let pages: (string | null)[];
let answers: Record<string, (call: Call) => Response>;
let quotation: { status: string; updatedAt: string; values: QuotationForm } & Record<
  string,
  unknown
>;
const last = (name: string) => calls.filter((call) => call.name === name).at(-1)?.body;
const INQUIRY = {
  id: 'i1',
  reference: 'REQ-2026-001',
  need: 'part',
  company: '',
  contactName: 'Mona',
  message: 'ACS580',
  status: 'new',
  createdAt: TIME(0),
  phone: '+201000000000',
  email: null,
  language: 'en',
  template: 'a',
  notes: [],
  history: [],
  quotations: [],
};

beforeEach(() => {
  calls = [];
  pages = [];
  quotation = {
    id: 'q1',
    reference: 'PIIS-2026-001',
    status: 'draft',
    updatedAt: TIME(0),
    issueDate: null,
    inquiryId: null,
    revisionOf: null,
    values: {
      language: 'en',
      customerCompany: 'Nile Foods',
      customerContact: null,
      customerPhone: null,
      customerEmail: null,
      customerAddress: null,
      currency: 'EGP',
      discount: '0',
      tax: '14',
      validUntil: null,
      leadTime: null,
      paymentTerms: null,
      conditions: null,
      items: [{ description: 'Drive', partNumber: '', quantity: '2', unitPrice: '100' }],
    },
    totals: { subtotalMinor: 20000, discountMinor: 0, taxMinor: 2800, totalMinor: 22800 },
    history: [{ id: 'h', from: null, to: 'draft', actorName: 'X', note: null, createdAt: TIME(0) }],
  };
  answers = {
    'GET /v1/auth/me': () =>
      Response.json({
        id: 'u1',
        email: 'x@example.com',
        name: 'X',
        role: 'owner',
        permissions: PERMISSION_KEYS,
        language: 'en',
        sidebar: 'expanded',
        mustChangePassword: false,
      }),
    'GET /v1/quotations/q1': () => Response.json(quotation),
    'POST /v1/quotations/q1/preview': () => Response.json({ html: '<p>paper</p>' }),
    'PUT /v1/quotations/q1': ({ body }) => {
      const read = quotationInputSchema.parse(body);
      quotation = {
        ...quotation,
        values: { ...body, seenAt: undefined } as unknown as QuotationForm,
        updatedAt: TIME(1),
        totals: totalsOf(read),
      };
      return Response.json(quotation);
    },
    'POST /v1/quotations/q1/issue': () => {
      quotation = { ...quotation, status: 'issued', updatedAt: TIME(2), issueDate: '2026-12-30' };
      return Response.json(quotation);
    },
    'PATCH /v1/quotations/q1/status': ({ body }) => {
      quotation = { ...quotation, status: String(body.status) };
      return Response.json(quotation);
    },
    'GET /v1/inquiries/i1': () => Response.json(INQUIRY),
    'GET /v1/inquiries': () => Response.json({ inquiries: [INQUIRY], total: 1 }),
    'POST /v1/quotations': () => Response.json(quotation, { status: 201 }),
  };
  vi.stubGlobal('fetch', async (address: string, init: RequestInit = {}) => {
    const name = `${init.method ?? 'GET'} ${new URL(address).pathname}`;
    const call = { name, body: init.body ? JSON.parse(String(init.body)) : {} };
    calls.push(call);
    if (name === 'GET /v1/inquiries') pages.push(new URL(address).searchParams.get('page'));
    return answers[name]?.(call) ?? refuse(404, 'not_found');
  });
});
async function open(path: string, title: string) {
  const router = createMemoryRouter(routes, { initialEntries: [`/admin/${path}`] });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1, name: title });
  return router;
}

it('counts while typing, saves, and can then be issued', async () => {
  await open('quotations?id=q1', 'PIIS-2026-001');
  expect(screen.getByText('228.00 EGP')).toBeVisible();
  await user.click(screen.getByRole('button', { name: 'Add item' }));
  const second = screen.getByRole('group', { name: /Item 2/ });
  await user.type(within(second).getByRole('textbox', { name: /Description/ }), 'Repair');
  // Not a number yet, so no total is claimed
  expect(screen.getByText('-')).toBeVisible();
  await user.type(within(second).getByRole('textbox', { name: /Unit price/ }), '٥٠٫٥');
  expect(screen.getByText('285.57 EGP')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Issue quotation' })).toBeDisabled();

  await user.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Issue quotation' })).toBeEnabled(),
  );
  expect(last('PUT /v1/quotations/q1')).toMatchObject({ seenAt: TIME(0) });
  await user.click(screen.getByRole('button', { name: 'Issue quotation' }));
  await user.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Issue quotation' }),
  );
  expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeVisible();
  // The version after saving, not the one that was opened
  expect(last('POST /v1/quotations/q1/issue')).toEqual({ seenAt: TIME(1) });
  expect(screen.queryByRole('textbox', { name: /Description/ })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Change' }));
  await waitFor(() => expect(screen.getAllByText('Sent')[0]).toBeVisible());
  expect(last('PATCH /v1/quotations/q1/status')).toEqual({
    status: 'sent',
    current: 'issued',
    note: '',
  });
});

it('shows which line is wrong', async () => {
  answers['PUT /v1/quotations/q1'] = () =>
    refuse(422, 'validation_failed', { 'items.0.unitPrice': 'invalid_amount' });
  await open('quotations?id=q1', 'PIIS-2026-001');
  const price = screen.getByRole('textbox', { name: /Unit price/ });
  await user.clear(price);
  await user.type(price, '1,5');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText(/Enter a number like 1500/)).toBeVisible();
  expect(price).toBeInvalid();
});

it('says why a PDF cannot be made', async () => {
  quotation = { ...quotation, status: 'issued' };
  answers['POST /v1/quotations/q1/pdf'] = () => refuse(503, 'unavailable');
  await open('quotations?id=q1', 'PIIS-2026-001');
  await user.click(screen.getByRole('button', { name: 'Download PDF' }));
  expect(await screen.findByText(/not available on the server/)).toBeVisible();
});

it('turns a request into a quotation', async () => {
  const router = await open('requests', 'Requests');
  // Without a company, the name of the person identifies the request
  expect((await screen.findAllByText('Mona'))[0]).toBeVisible();
  await user.click(screen.getAllByRole('button', { name: 'Open REQ-2026-001' })[0] as HTMLElement);
  expect(await screen.findByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
    'href',
    'https://wa.me/201000000000',
  );
  await user.click(screen.getByRole('button', { name: 'Make a quotation' }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/quotations'));
  expect(last('POST /v1/quotations')).toEqual({ inquiryId: 'i1' });
});

it('goes back a page when the last one becomes empty', async () => {
  const total = { value: 26 };
  answers['GET /v1/inquiries'] = () =>
    Response.json({ inquiries: total.value === 26 ? [INQUIRY] : [], total: total.value });
  await open('requests', 'Requests');
  await user.click(await screen.findByRole('button', { name: /next/i }));
  await waitFor(() => expect(pages.at(-1)).toBe('2'));
  total.value = 25;
  await user.type(screen.getByRole('searchbox'), ' ');
  window.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(pages.at(-1)).toBe('1'));
});

describe('emails', () => {
  const EMAIL = {
    id: 'e1',
    template: 'quotation',
    recipient: 'mona@example.com',
    subject: 'x',
    status: 'failed',
    attempts: 1,
    error: 'provider_403',
    createdAt: TIME(0),
  };
  let log: { isReady: boolean; emails: object[] };
  beforeEach(() => {
    log = { isReady: true, emails: [] };
    quotation = {
      ...quotation,
      status: 'issued',
      values: { ...quotation.values, customerEmail: 'mona@example.com' },
    };
    answers['GET /v1/emails'] = () => Response.json(log);
    answers['POST /v1/quotations/q1/email/preview'] = () =>
      Response.json({
        subject: 'Quotation PIIS-2026-001',
        html: '<p>x</p>',
        attachment: 'PIIS-2026-001.pdf',
        message: 'Standard text',
      });
    answers['POST /v1/quotations/q1/email'] = () =>
      Response.json({ isQueued: true }, { status: 202 });
  });
  const compose = async () => {
    await open('quotations?id=q1', 'PIIS-2026-001');
    await user.click(screen.getByRole('button', { name: 'Send by email' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText('PIIS-2026-001.pdf')).toBeVisible();
    return dialog;
  };

  it('starts with the address and the standard text, and sends what was changed', async () => {
    const dialog = await compose();
    expect(dialog.getByLabelText(/^To/)).toHaveValue('mona@example.com');
    const message = dialog.getByLabelText('Email text');
    expect(message).toHaveValue('Standard text');
    await user.type(message, ' and more');
    answers['POST /v1/quotations/q1/email'] = () =>
      refuse(422, 'validation_failed', { to: 'invalid' });
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(await dialog.findByText('Enter a valid email address.')).toBeVisible();
    const first = last('POST /v1/quotations/q1/email');
    expect(first).toMatchObject({ to: 'mona@example.com', message: 'Standard text and more' });
    answers['POST /v1/quotations/q1/email'] = () =>
      Response.json({ isQueued: true }, { status: 202 });
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    // The same key, so the server recognises a second press
    expect(last('POST /v1/quotations/q1/email')?.key).toBe(first?.key);
  });

  it('counts a changed text as another email', async () => {
    const dialog = await compose();
    answers['POST /v1/quotations/q1/email'] = () => refuse(500, 'internal_error');
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    expect(await dialog.findByRole('alert')).toBeVisible();
    const first = last('POST /v1/quotations/q1/email');
    await user.type(dialog.getByLabelText('Email text'), '!');
    await user.click(dialog.getByRole('button', { name: 'Send email' }));
    await waitFor(() => expect(last('POST /v1/quotations/q1/email')).not.toBe(first));
    expect(last('POST /v1/quotations/q1/email')?.key).not.toBe(first?.key);
  });

  it('can be seen but not sent while the server is not connected', async () => {
    log.isReady = false;
    const dialog = await compose();
    expect(dialog.getByText(/not set up on the server yet/)).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Send email' })).toBeDisabled();
  });

  it('show why one failed, and try it again', async () => {
    log.emails = [EMAIL];
    answers['POST /v1/emails/e1/retry'] = () => {
      log.emails = [{ ...EMAIL, status: 'sent', error: null }];
      return new Response(null, { status: 204 });
    };
    await open('quotations?id=q1', 'PIIS-2026-001');
    expect(await screen.findByText(/has not verified the domain/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument(),
    );
    const entry = screen.getByText(/mona@example\.com/).closest('li') as HTMLElement;
    expect(within(entry).getByText('Sent')).toBeVisible();
  });
});
