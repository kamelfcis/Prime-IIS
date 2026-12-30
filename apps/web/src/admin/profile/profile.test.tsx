import { PERMISSION_KEYS, type Employee, type Profile } from '@prime/shared';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';

const user = userEvent.setup({ delay: null });
const TIME = (second: number) => new Date(Date.UTC(2026, 11, 30, 0, 0, second)).toISOString();
type Call = { name: string; body: Record<string, unknown> };
let calls: Call[];
let answers: Record<string, (call: Call) => Response>;
const last = (name: string) => calls.filter((call) => call.name === name).at(-1)?.body;
const refuse = (status: number, code: string, fields?: object) =>
  Response.json({ error: { code, message: 'x', requestId: 'r', fields } }, { status });

const page = (id: string, title: string, canHide = true): Profile['pages'][number] => ({
  id,
  title,
  canHide,
  texts: [{ key: `${id}.0`, approved: `Text of ${title}` }],
  pictures: [{ key: `${id}.0`, approvedId: 'approved', picture: null }],
});
let profile: Profile;
beforeEach(() => {
  calls = [];
  profile = {
    id: 'p1',
    language: 'en',
    version: 1,
    status: 'draft',
    isActive: false,
    createdAt: TIME(0),
    updatedAt: TIME(0),
    content: { order: ['01', '02', '03', '16'], hidden: [], texts: {}, pictures: {} },
    pages: [page('01', 'Cover', false), page('02', 'About'), page('03', 'Drives')].concat(
      page('16', 'Back', false),
    ),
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
    'GET /v1/profiles': () => Response.json({ versions: [profile] }),
    'GET /v1/profiles/p1': () => Response.json(profile),
    'POST /v1/profiles/p1/preview': () => Response.json({ html: '<p>paper</p>' }),
    'PUT /v1/profiles/p1': ({ body }) => {
      profile = {
        ...profile,
        content: body.content as Profile['content'],
        updatedAt: TIME(1),
      };
      return Response.json(profile);
    },
  };
  vi.stubGlobal('fetch', async (address: string, init: RequestInit = {}) => {
    const name = `${init.method ?? 'GET'} ${new URL(address).pathname}`;
    const call = { name, body: init.body ? JSON.parse(String(init.body)) : {} };
    calls.push(call);
    return answers[name]?.(call) ?? refuse(404, 'not_found');
  });
});
async function open(path: string, title: string) {
  const router = createMemoryRouter(routes, { initialEntries: [`/admin/${path}`] });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { level: 1, name: title });
  return router;
}
const save = () => user.click(screen.getByRole('button', { name: 'Save' }));

describe('the company profile', () => {
  it('stores only what differs from the approved pages', async () => {
    await open('profile?lang=en', 'Company profile');
    await user.click(await screen.findByRole('button', { name: /Drives$/ }));
    const text = screen.getByLabelText('Text 1');
    expect(text).toHaveValue('Text of Drives');
    await user.type(text, '!{Backspace}');
    // The approved text again, so nothing has changed
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.type(text, '!');
    await user.click(screen.getByRole('button', { name: 'Move Drives up' }));
    await user.click(screen.getByRole('switch', { name: 'Show About' }));
    // The cover and the back stay where they are
    expect(screen.getByRole('button', { name: 'Move Drives up' })).toBeDisabled();
    expect(screen.queryByRole('switch', { name: 'Show Cover' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve version' })).toBeDisabled();
    await save();
    await screen.findByText('Saved');
    expect(last('PUT /v1/profiles/p1')).toEqual({
      content: {
        order: ['01', '03', '02', '16'],
        hidden: ['02'],
        texts: { '03.0': 'Text of Drives!' },
        pictures: {},
      },
      seenAt: TIME(0),
    });

    await user.click(screen.getByRole('button', { name: 'Back to the original' }));
    expect(screen.getByLabelText('Text 1')).toHaveValue('Text of Drives');
    await save();
    await waitFor(() =>
      expect(last('PUT /v1/profiles/p1')).toMatchObject({ content: { texts: {} } }),
    );
  });

  it('says what is missing before it can be approved', async () => {
    answers['POST /v1/profiles/p1/approve'] = () =>
      refuse(422, 'validation_failed', { content: 'placeholder' });
    await open('profile?id=p1', 'Company profile');
    await user.click(await screen.findByRole('button', { name: 'Approve version' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Approve version' }),
    );
    expect(await screen.findByText(/\[brackets\] is not written yet/)).toBeVisible();
  });

  it('cannot be changed any more after approval', async () => {
    profile = { ...profile, status: 'approved', isActive: true };
    await open('profile?id=p1', 'Company profile');
    expect(await screen.findByText(/cannot be changed. Make a new version/)).toBeVisible();
    expect(screen.getByLabelText('Text 1')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });
});

describe('requests for the profile', () => {
  const REQUEST = {
    id: 'r1',
    email: 'buyer@example.com',
    company: null,
    contactName: null,
    language: 'en',
    status: 'pending',
    decidedBy: null,
    decidedAt: null,
    note: null,
    link: null,
    createdAt: TIME(0),
  };
  const approved = { ...REQUEST, status: 'approved', decidedBy: 'X', decidedAt: TIME(1) };
  let request: object;
  const start = async (isReady: boolean, url: string | null) => {
    request = REQUEST;
    answers['GET /v1/profile-requests/r1'] = () => Response.json(request);
    answers['GET /v1/emails'] = () => Response.json({ isReady, emails: [] });
    answers['POST /v1/profile-requests/r1/approve'] = () => {
      request = approved;
      return Response.json({ request, url });
    };
    await open('profile-requests?id=r1', 'buyer@example.com');
    return screen.findByText(isReady ? /gets an email with a link/ : /copy and send yourself/);
  };

  it('show the link once when nobody else can send it', async () => {
    await start(false, 'https://example.com/document/key');
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('https://example.com/document/key')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument();
  });

  it('send the link by email when the server can', async () => {
    await start(true, null);
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(/the email is on its way/)).toBeVisible();
    expect(screen.queryByText(/Copy the link now/)).not.toBeInTheDocument();
  });

  it('need an approved profile first', async () => {
    await start(true, null);
    answers['POST /v1/profile-requests/r1/approve'] = () =>
      refuse(409, 'conflict', { id: 'no_profile' });
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText(/No version of the profile is approved/)).toBeVisible();
  });
});

it('opens a new employee after saving, so that saving again changes the same one', async () => {
  let employees: Employee[] = [];
  answers['GET /v1/employees'] = () => Response.json({ employees });
  answers['POST /v1/employees'] = ({ body }) => {
    const created = {
      id: 'e1',
      slug: 'sample-person',
      qrTarget: 'https://example.com/card/sample-person',
      photo: null,
      updatedAt: TIME(1),
      values: body,
    } as unknown as Employee;
    employees = [created];
    return Response.json(created, { status: 201 });
  };
  answers['POST /v1/employees/e1/preview'] = () => Response.json({ html: '<p>card</p>' });
  const router = await open('cards', 'Business cards');
  await user.click((await screen.findAllByRole('button', { name: 'Add employee' }))[0] as Element);
  await user.type(screen.getByLabelText(/^Name \(Arabic/), 'موظف');
  await user.type(screen.getByLabelText(/^Name \(English/), 'Sample Person');
  await save();
  expect(await screen.findByText(/card\/sample-person/)).toBeVisible();
  expect(router.state.location.search).toBe('?id=e1');
  // Printing waits until nothing is missing on the card
  expect(screen.getByText(/Complete job title, phone and email/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Print file as PDF' })).toBeDisabled();
});
