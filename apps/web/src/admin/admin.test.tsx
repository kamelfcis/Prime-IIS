import { CLIENT_HEADER, PERMISSION_KEYS, ROLES, type Me } from '@prime/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app/routes';
import { createQueryClient } from '../lib/query-client';
import { setWindowWidth } from '../test/setup';
import { ADMIN_SCREENS } from './navigation';

const OWNER: Me = {
  id: 'u1',
  email: 'owner@example.com',
  name: 'Test Owner',
  role: 'owner',
  permissions: PERMISSION_KEYS,
  language: 'ar',
  sidebar: 'expanded',
  mustChangePassword: false,
};
const SALES_USER = {
  id: 'u2',
  email: 'sales@example.com',
  name: 'Mona Samir',
  role: 'sales',
  status: 'active',
  mustChangePassword: false,
  lastLoginAt: '2026-12-29T10:00:00.000Z',
};
type Answer = (body: Record<string, unknown>) => Response;
const fail = (status: number, code: string, more: object = {}) =>
  Response.json({ error: { code, message: 'x', requestId: 'r', ...more } }, { status });
const nothing = () => new Response(null, { status: 204 });

let me: Me | null;
let answers: Record<string, Answer>;
/** What the page sent, such as "PATCH /v1/auth/me". */
let calls: { name: string; body: Record<string, unknown>; headers: Headers }[];

beforeEach(() => {
  me = OWNER;
  calls = [];
  answers = {
    'GET /v1/overview': () =>
      Response.json({
        requests: { new: 3, total: 7 },
        profileRequests: null,
        quotations: null,
        services: null,
        categories: null,
        pictures: null,
        website: null,
        activity: null,
      }),
    'GET /v1/auth/me': () => (me ? Response.json(me) : fail(401, 'unauthenticated')),
    'PATCH /v1/auth/me': (body) => {
      me = { ...OWNER, ...me, ...body };
      return Response.json(me);
    },
    'GET /v1/users': () => Response.json({ users: [{ ...SALES_USER, ...OWNER }, SALES_USER] }),
    'GET /v1/media': () => Response.json({ items: [], total: 0, page: 1, pageSize: 24 }),
    'GET /v1/audit': () => Response.json({ entries: [], next: null }),
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const name = `${init.method ?? 'GET'} ${new URL(url).pathname}`;
      const body = init.body ? JSON.parse(String(init.body)) : {};
      calls.push({ name, body, headers: new Headers(init.headers) });
      return answers[name]?.(body) ?? fail(404, 'not_found');
    }),
  );
});

function open(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const sent = (name: string) => calls.filter((call) => call.name === name);
const html = document.documentElement;

describe('signing in', () => {
  beforeEach(() => {
    me = null;
  });
  const fill = async (email = 'owner@example.com', password = 'violet kettle orbit') => {
    await userEvent.type(await screen.findByLabelText('الإيميل'), email);
    await userEvent.type(screen.getByLabelText('كلمة المرور'), password);
    await userEvent.click(screen.getByRole('button', { name: 'دخول' }));
  };

  it('returns to the page that was asked for', async () => {
    answers['POST /v1/auth/login'] = () => {
      me = OWNER;
      return nothing();
    };
    const router = open('/admin/services');
    await fill();
    expect(await screen.findByRole('heading', { name: 'الخدمات' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/admin/services');
    const [login] = sent('POST /v1/auth/login');
    expect(login?.body).toEqual({ email: 'owner@example.com', password: 'violet kettle orbit' });
    expect(login?.headers.has(CLIENT_HEADER)).toBe(true);
    // Nothing about the session is readable for scripts
    expect(JSON.stringify(window.localStorage)).not.toMatch(/violet|owner@/);
  });

  it.each([
    [() => fail(401, 'invalid_credentials'), 'الإيميل أو كلمة المرور غير صحيحة.'],
    [
      () => fail(429, 'too_many_attempts', { retryAfterSeconds: 840 }),
      'محاولات كتير. استنى 14 دقيقة وجرّب تاني.',
    ],
    [
      () => {
        throw new TypeError('failed');
      },
      'تعذّر الوصول إلى الـ API',
    ],
  ])('explains a refusal %#', async (answer, message) => {
    answers['POST /v1/auth/login'] = answer;
    open('/admin/login');
    await fill();
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });

  it('shows which field is wrong', async () => {
    answers['POST /v1/auth/login'] = () =>
      fail(422, 'validation_failed', { fields: { email: 'invalid' } });
    open('/admin/login');
    await fill('abc');
    expect(await screen.findByText('اكتب إيميل صحيح.')).toBeVisible();
    expect(screen.getByLabelText('الإيميل')).toBeInvalid();
  });

  it('can show the password', async () => {
    open('/admin/login');
    const input = await screen.findByLabelText('كلمة المرور');
    expect(input).toHaveAttribute('type', 'password');
    await userEvent.click(screen.getByRole('button', { name: 'أظهر كلمة المرور' }));
    expect(input).toHaveAttribute('type', 'text');
  });
});

describe('the session', () => {
  it('asks to sign in again when it ends during work', async () => {
    const router = open('/admin/services');
    await screen.findByRole('heading', { name: 'الخدمات' });
    answers['GET /v1/users'] = () => fail(401, 'unauthenticated');
    await userEvent.click(screen.getByRole('link', { name: 'المستخدمون' }));
    expect(await screen.findByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
    expect(router.state.location.state).toEqual({ from: '/admin/users' });
  });

  it('does not show the sign-in page when only the connection is broken', async () => {
    answers['GET /v1/auth/me'] = () => {
      throw new TypeError('failed');
    };
    open('/admin');
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent('تعذّر');
    expect(screen.queryByLabelText('كلمة المرور')).toBeNull();
  });

  it('signs out', async () => {
    answers['POST /v1/auth/logout'] = nothing;
    open('/admin');
    await userEvent.click(await screen.findByRole('button', { name: /حسابي/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'خروج' }));
    expect(await screen.findByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
  });

  it('allows nothing before a temporary password is replaced', async () => {
    me = { ...OWNER, mustChangePassword: true };
    answers['POST /v1/auth/password'] = () => {
      me = OWNER;
      return nothing();
    };
    open('/admin/services');
    await userEvent.type(await screen.findByLabelText('كلمة المرور المؤقتة'), 'old');
    expect(screen.queryByRole('navigation')).toBeNull();
    await userEvent.type(screen.getByLabelText('كلمة المرور الجديدة'), 'copper lantern field');
    await userEvent.click(screen.getByRole('button', { name: 'غيّر كلمة المرور' }));
    expect(await screen.findByRole('heading', { name: 'الخدمات' })).toBeVisible();
  });
});

describe('the frame', () => {
  it('starts with the numbers of the role', async () => {
    open('/admin');
    const numbers = await screen.findByRole('list', { name: 'أرقام' });
    expect(within(numbers).getAllByRole('listitem')).toHaveLength(1);
    expect(within(numbers).getByRole('link', { name: /3\s*طلبات جديدة\s*من 7/ })).toBeVisible();
    expect(html).toHaveAttribute('data-surface', 'dashboard');
  });

  it('says so when the API is down, and tries again on request', async () => {
    answers['GET /v1/overview'] = () => fail(500, 'internal_error');
    open('/admin');
    await userEvent.click(await screen.findByRole('button', { name: 'أعد المحاولة' }));
    await vi.waitFor(() => expect(sent('GET /v1/overview')).toHaveLength(2));
  });

  it('keeps language and sidebar in the account', async () => {
    open('/admin/services');
    await userEvent.click(await screen.findByRole('button', { name: 'English' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Collapse menu' }));
    await vi.waitFor(() => expect(me).toMatchObject({ language: 'en', sidebar: 'collapsed' }));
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

  it('ignores a damaged stored language', async () => {
    me = null;
    window.localStorage.setItem('prime-admin-language', 'fr');
    open('/admin/login');
    expect(await screen.findByRole('heading', { name: 'تسجيل الدخول' })).toBeVisible();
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
    open(`/admin/${path}`);
    expect(await screen.findByRole('heading', { level: 1, name: label.ar })).toBeVisible();
  });
});

describe('rights', () => {
  beforeEach(() => {
    me = { ...OWNER, role: 'sales', permissions: [...ROLES.sales.permissions] };
  });

  it('shows only the screens of the role', async () => {
    open('/admin');
    const menu = await screen.findByRole('navigation', { name: 'لوحة التحكم' });
    const names = within(menu)
      .getAllByRole('link')
      .map((link) => link.textContent);
    expect(names).toEqual(['الرئيسية', 'الطلبات', 'عروض الأسعار']);
  });

  it('explains a screen that the role does not include, and asks for no data', async () => {
    open('/admin/users');
    expect(await screen.findByText('الشاشة دي مش ضمن صلاحياتك')).toBeVisible();
    expect(sent('GET /v1/users')).toHaveLength(0);
  });
});

describe('users', () => {
  it('adds a user and shows the temporary password once', async () => {
    answers['POST /v1/users'] = () =>
      Response.json(
        { user: SALES_USER, temporaryPassword: 'abcd-efgh-jkmn-pqrs' },
        { status: 201 },
      );
    open('/admin/users');
    await userEvent.click(await screen.findByRole('button', { name: 'أضف مستخدم' }));
    await userEvent.type(await screen.findByLabelText(/^الاسم/), 'Mona Samir');
    await userEvent.type(screen.getByLabelText(/^الإيميل/), 'sales@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'أنشئ الحساب' }));
    expect(await screen.findByText('abcd-efgh-jkmn-pqrs')).toBeVisible();
    expect(sent('POST /v1/users')[0]?.body).toEqual({
      name: 'Mona Samir',
      email: 'sales@example.com',
      role: 'sales',
    });
    await userEvent.click(screen.getByRole('button', { name: 'تمام' }));
    expect(screen.queryByText('abcd-efgh-jkmn-pqrs')).toBeNull();
  });

  it('keeps the form and explains an email that is taken', async () => {
    answers['POST /v1/users'] = () => fail(409, 'conflict', { fields: { email: 'taken' } });
    open('/admin/users');
    await userEvent.click(await screen.findByRole('button', { name: 'أضف مستخدم' }));
    await userEvent.type(await screen.findByLabelText(/^الاسم/), 'Mona Samir');
    await userEvent.click(screen.getByRole('button', { name: 'أنشئ الحساب' }));
    expect(await screen.findByText('الإيميل ده له حساب بالفعل.')).toBeVisible();
    expect(screen.getByLabelText(/^الاسم/)).toHaveValue('Mona Samir');
  });

  it('asks before it disables an account', async () => {
    answers['PATCH /v1/users/u2'] = () => Response.json({ ...SALES_USER, status: 'disabled' });
    open('/admin/users');
    const [edit] = await screen.findAllByRole('button', { name: 'عدّل Mona Samir' });
    await userEvent.click(edit as HTMLElement);
    await userEvent.click(await screen.findByRole('button', { name: 'أوقف الحساب' }));
    expect(sent('PATCH /v1/users/u2')).toHaveLength(0);
    const question = await screen.findByRole('alertdialog');
    await userEvent.click(within(question).getByRole('button', { name: 'أوقف الحساب' }));
    await vi.waitFor(() => expect(sent('PATCH /v1/users/u2')).toHaveLength(1));
    expect(sent('PATCH /v1/users/u2')[0]?.body).toEqual({ status: 'disabled' });
  });

  it('does not offer to lock yourself out', async () => {
    open('/admin/users');
    const [edit] = await screen.findAllByRole('button', { name: 'عدّل Test Owner' });
    await userEvent.click(edit as HTMLElement);
    expect(await screen.findByRole('combobox', { name: 'الدور' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'أوقف الحساب' })).toBeNull();
  });
});

describe('audit log', () => {
  const entry = {
    id: 'a2',
    action: 'user.updated',
    actorName: 'Test Owner',
    summary: 'sales@example.com',
    changes: { role: { from: 'sales', to: 'editor' }, internal: 'x' },
    createdAt: '2026-12-29T10:00:00.000Z',
  };

  it('puts changes into words and loads older entries', async () => {
    let page = 0;
    answers['GET /v1/audit'] = () => {
      page += 1;
      return Response.json(
        page === 1
          ? { entries: [entry], next: 'a2' }
          : { entries: [{ ...entry, id: 'a1', action: 'future.action' }], next: null },
      );
    };
    open('/admin/audit');
    const table = await screen.findByRole('table');
    expect(within(table).getByText('الدور: من مبيعات إلى محرر محتوى')).toBeVisible();
    expect(within(table).queryByText(/internal/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'اعرض الأقدم' }));
    // An action this version does not know yet still appears
    expect(await within(table).findByText('future.action')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'اعرض الأقدم' })).toBeNull();
  });
});
