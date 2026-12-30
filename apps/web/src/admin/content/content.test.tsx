import {
  contentSectionSchema,
  PERMISSION_KEYS,
  ROLES,
  type Me,
  type Permission,
} from '@prime/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { setWindowWidth } from '../../test/setup';

const user = userEvent.setup({ delay: null });
const TIME = (second: number) => new Date(Date.UTC(2026, 11, 30, 0, 0, second)).toISOString();
const service = (id: string, nameEn: string, status = 'published') => ({
  id,
  status,
  updatedAt: TIME(0),
  picture: null,
  values: {
    nameAr: `عربي ${nameEn}`,
    nameEn,
    descriptionAr: '',
    descriptionEn: `About ${nameEn}`,
    availability: 'core',
    mediaId: null,
  },
});
type Item = ReturnType<typeof service>;
type Call = { name: string; body: Record<string, unknown>; query: URLSearchParams };
const refuse = (status: number, code: string, fields?: object) =>
  Response.json({ error: { code, message: 'x', requestId: 'r', fields } }, { status });

let me: Me;
let items: Item[];
let calls: Call[];
let answers: Record<string, (call: Call) => Response>;
let hasChanges: boolean;
const sent = (name: string) => calls.filter((call) => call.name === name);
const last = (name: string) => sent(name).at(-1)?.body;

const actAs = (role: 'owner' | 'editor') => {
  const permissions: readonly Permission[] =
    role === 'owner' ? PERMISSION_KEYS : ROLES[role].permissions;
  me = {
    id: 'u1',
    email: 'x@example.com',
    name: 'X',
    role,
    permissions: [...permissions],
    language: 'en',
    sidebar: 'expanded',
    mustChangePassword: false,
  };
};

beforeEach(() => {
  actAs('owner');
  calls = [];
  hasChanges = false;
  items = [service('s1', 'Motors'), service('s2', 'Drives'), service('s3', 'Training', 'draft')];
  const find = ({ name }: Call) => items.find(({ id }) => name.includes(`/${id}`)) as Item;
  answers = {
    'GET /v1/auth/me': () => Response.json(me),
    'GET /v1/website': () =>
      Response.json({
        active: 'a',
        previous: null,
        templates: [{ id: 'a', nameEn: 'A', nameAr: 'A', descriptionAr: '', descriptionEn: '' }],
        history: [],
        publishedAt: TIME(0),
        hasChanges,
        isLive: true,
      }),
    'POST /v1/website/publish': () => {
      hasChanges = false;
      return new Response(null, { status: 204 });
    },
    'POST /v1/website/preview-links': () =>
      Response.json({ token: 'a.draft.1.x', expiresAt: TIME(50) }),
    'GET /v1/content/services': ({ query }) => {
      const q = query.get('q') ?? '';
      const found = items.filter(({ values }) => values.nameEn.toLowerCase().includes(q));
      return Response.json({ items: found, total: found.length });
    },
    'GET /v1/content/services/s1': (call) => Response.json(find(call)),
    'GET /v1/content/services/s2': (call) => Response.json(find(call)),
    'GET /v1/content/services/s9': (call) => Response.json(find(call)),
    'POST /v1/content/services': ({ body }) => {
      const item = { ...service('s9', 'x', 'draft'), values: body as Item['values'] };
      items = [...items, item];
      return Response.json(item, { status: 201 });
    },
    'PUT /v1/content/services/s1': (call) => {
      const item = { ...find(call), values: call.body as Item['values'], updatedAt: TIME(1) };
      items = items.map((old) => (old.id === item.id ? item : old));
      hasChanges = true;
      return Response.json(item);
    },
    'PATCH /v1/content/services/s3/status': (call) => {
      const item = { ...find(call), status: String(call.body.status) };
      items = items.map((old) => (old.id === item.id ? item : old));
      return Response.json(item);
    },
    'POST /v1/content/services/s2/move': () => {
      items = [items[1], items[0], items[2]] as Item[];
      return new Response(null, { status: 204 });
    },
    'DELETE /v1/content/services/s1': () => {
      items = items.slice(1);
      return new Response(null, { status: 204 });
    },
  };
  vi.stubGlobal('fetch', async (address: string, init: RequestInit = {}) => {
    const url = new URL(address);
    const name = `${init.method ?? 'GET'} ${url.pathname}`;
    const call = {
      name,
      body: init.body ? JSON.parse(String(init.body)) : {},
      query: url.searchParams,
    };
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
const names = () =>
  within(screen.getByRole('list', { name: 'Services' }))
    .getAllByRole('switch')
    .map((element) => element.getAttribute('aria-label')?.replace(/Show (.*) on the.*/, '$1'));
const row = (name: RegExp) => screen.findByRole('button', { name });

describe('a list with its form', () => {
  it('saves an entry with the version that was opened', async () => {
    await open('services', 'Services');
    await user.click(await row(/^Motors/));
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    const name = screen.getByRole('textbox', { name: /Name \(English\)/ });
    await user.clear(name);
    await user.type(name, 'Pumps');
    await user.click(save);
    expect(await screen.findByText(/Saved\. Visitors see it after/)).toBeVisible();
    expect(last('PUT /v1/content/services/s1')).toMatchObject({
      nameEn: 'Pumps',
      nameAr: 'عربي Motors',
      seenAt: TIME(0),
    });
    await waitFor(() => expect(names()).toEqual(['Pumps', 'Drives', 'Training']));
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    // The next step appears by itself
    await user.click(await screen.findByRole('button', { name: 'Publish changes' }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Publish changes' })).not.toBeInTheDocument(),
    );
  });

  it('shows problems below their fields, and offers the newer version after a conflict', async () => {
    const { 'PUT /v1/content/services/s1': works } = answers;
    answers['PUT /v1/content/services/s1'] = () =>
      refuse(422, 'validation_failed', { nameEn: 'too_long' });
    await open('services?item=s1', 'Services');
    const name = await screen.findByRole('textbox', { name: /Name \(English\)/ });
    await user.type(name, '!');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Check the fields with a note below them.')).toBeVisible();
    expect(name).toBeInvalid();

    answers['PUT /v1/content/services/s1'] = () => {
      items = items.map((item) =>
        item.id === 's1' ? { ...service('s1', 'By a colleague'), updatedAt: TIME(5) } : item,
      );
      return refuse(409, 'conflict');
    };
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Someone else changed this/)).toBeVisible();
    // The own text stays until the person decides
    expect(name).toHaveValue('Motors!');
    await waitFor(() => expect(names()[0]).toBe('By a colleague'));
    await user.click(screen.getByRole('button', { name: 'Load the new version' }));
    expect(name).toHaveValue('By a colleague');

    if (works) answers['PUT /v1/content/services/s1'] = works;
    await user.type(name, '!');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(last('PUT /v1/content/services/s1')).toMatchObject({ seenAt: TIME(5) }),
    );
  });

  it('adds an entry and opens it', async () => {
    const router = await open('services', 'Services');
    await user.click(await screen.findByRole('button', { name: 'Add service' }));
    await user.type(await screen.findByRole('textbox', { name: /Name \(Arabic\)/ }), 'لوحات');
    await user.type(screen.getByRole('textbox', { name: /Name \(English\)/ }), 'Panels');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(router.state.location.search).toBe('?item=s9'));
    expect(last('POST /v1/content/services')).toMatchObject({ nameAr: 'لوحات', nameEn: 'Panels' });
    expect(await screen.findByRole('button', { name: 'Delete' })).toBeVisible();
    expect(sent('POST /v1/content/services')).toHaveLength(1);
  });

  it('shows, moves and deletes', async () => {
    await open('services', 'Services');
    const isShown = await screen.findByRole('switch', { name: 'Show Training on the website' });
    expect(isShown).not.toBeChecked();
    await user.click(isShown);
    await waitFor(() => expect(isShown).toBeChecked());

    await user.click(screen.getByRole('button', { name: 'Move Motors up' }));
    await user.click(screen.getByRole('button', { name: 'Move Training down' }));
    await user.click(screen.getByRole('button', { name: 'Move Drives up' }));
    await waitFor(() => expect(names()).toEqual(['Drives', 'Motors', 'Training']));
    expect(calls.filter(({ name }) => name.endsWith('/move'))).toHaveLength(1);

    await user.click(await row(/^Motors/));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const question = await screen.findByRole('alertdialog', { name: 'Delete Motors?' });
    await user.click(within(question).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(sent('DELETE /v1/content/services/s1')).toHaveLength(1));
  });

  it('cannot change the order of search results', async () => {
    await open('services', 'Services');
    await user.type(await screen.findByRole('searchbox', { name: 'Search' }), 'r');
    await waitFor(() => expect(names()).toEqual(['Motors', 'Drives', 'Training']));
    await screen.findByText(/Clear the search/);
    expect(screen.queryByRole('button', { name: /^Move/ })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'zzz');
    expect(await screen.findByText('Nothing matches this search')).toBeVisible();
  });

  it('asks before unsaved changes get lost', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    const router = await open('services?item=s1', 'Services');
    await user.type(await screen.findByRole('textbox', { name: /Name \(English\)/ }), '!');
    await user.click(await row(/^Drives/));
    await user.click(screen.getByRole('link', { name: 'Brands' }));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(router.state.location.search).toBe('?item=s1');
    expect(screen.getByRole('textbox', { name: /Name \(English\)/ })).toHaveValue('Motors!');
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    confirm.mockReturnValue(true);
    await user.click(await row(/^Drives/));
    await waitFor(() => expect(router.state.location.search).toBe('?item=s2'));
    // Nothing is left to lose
    await user.click(await row(/^Motors/));
    expect(confirm).toHaveBeenCalledTimes(3);
  });

  it('keeps typed text during a search and when the window gets smaller', async () => {
    let width = 1440;
    const listeners = new Set<() => void>();
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? Infinity);
      },
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    }));
    await open('services?item=s1', 'Services');
    await user.type(await screen.findByRole('textbox', { name: /Name \(English\)/ }), '!');
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'drives');
    await waitFor(() => expect(names()).toEqual(['Drives']));
    expect(screen.getByRole('textbox', { name: /Name \(English\)/ })).toHaveValue('Motors!');

    width = 390;
    act(() => listeners.forEach((listener) => listener()));
    const dialog = await screen.findByRole('dialog', { name: 'Edit' });
    expect(within(dialog).getByRole('textbox', { name: /Name \(English\)/ })).toHaveValue(
      'Motors!',
    );
  });

  it('locks the fields while saving, and gives the focus back', async () => {
    let finish = () => {};
    const works = answers['PUT /v1/content/services/s1'];
    const waiting = new Promise<void>((resolve) => (finish = resolve));
    answers['PUT /v1/content/services/s1'] = (call) =>
      waiting.then(() => works?.(call) as Response) as never;
    await open('services?item=s1', 'Services');
    const name = await screen.findByRole('textbox', { name: /Name \(English\)/ });
    await user.type(name, '!{Enter}');
    expect(name).toBeDisabled();
    finish();
    await waitFor(() => expect(name).toBeEnabled());
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveValue('Motors!');
  });

  it('still protects a form that stayed open after "leave"', async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    await open('services?item=s1', 'Services');
    await user.type(await screen.findByRole('textbox', { name: /Name \(English\)/ }), '!');
    await user.click(await row(/^Motors/));
    expect(screen.getByRole('textbox', { name: /Name \(English\)/ })).toHaveValue('Motors!');
    confirm.mockReturnValue(false);
    await user.click(await row(/^Drives/));
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('textbox', { name: /Name \(English\)/ })).toHaveValue('Motors!');
  });

  it('goes back a page when the last one becomes empty', async () => {
    let total = 51;
    answers['GET /v1/content/services'] = ({ query }) => {
      const isSecond = query.get('page') === '2';
      return Response.json({ items: isSecond ? items.slice(0, total - 50) : items, total });
    };
    answers['DELETE /v1/content/services/s1'] = () => {
      total = 50;
      return new Response(null, { status: 204 });
    };
    await open('services', 'Services');
    await waitFor(() => expect(names()).toHaveLength(3));
    await user.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(names()).toEqual(['Motors']));
    await user.click(await row(/^Motors/));
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }),
    );
    await waitFor(() => expect(names()).toHaveLength(3));
  });

  it('offers every category for a product, not only the first page', async () => {
    const category = (index: number) => ({
      ...service(`c${index}`, `Category ${index}`),
      values: {
        ...service('', `Category ${index}`).values,
        quoteNeedsAr: [],
        quoteNeedsEn: [],
      },
    });
    const all = Array.from({ length: 60 }, (_, index) => category(index));
    const empty = () => Response.json({ items: [], total: 0 });
    answers['GET /v1/content/products'] = empty;
    answers['GET /v1/content/brands'] = empty;
    answers['GET /v1/content/categories'] = ({ query }) => {
      const from = (Number(query.get('page')) - 1) * 50;
      return Response.json({ items: all.slice(from, from + 50), total: 60 });
    };
    await open('products?tab=products&item=new', 'Products');
    await waitFor(() => expect(sent('GET /v1/content/categories')).toHaveLength(2));
    await user.click(await screen.findByRole('combobox', { name: /Category/ }));
    expect(await screen.findByRole('option', { name: 'Category 59' })).toBeInTheDocument();
  });

  it('opens the form in a window on small screens', async () => {
    setWindowWidth(390);
    const router = await open('services', 'Services');
    await user.click(await row(/^Drives/));
    const dialog = await screen.findByRole('dialog', { name: 'Edit' });
    expect(within(dialog).getByRole('textbox', { name: /Name \(English\)/ })).toHaveValue('Drives');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.search).toBe(''));
  });
});

describe('pages and text', () => {
  const PRIVACY = { id: 'privacy-policy', isVisible: false, updatedAt: TIME(0) };
  beforeEach(() => {
    let policy = { ar: '', en: '' };
    let quote: object = {
      id: 'home-quote',
      isVisible: true,
      texts: { title: { ar: 'عنوان', en: 'Title' }, body: { ar: 'نص', en: 'Text' } },
      updatedAt: TIME(0),
    };
    let version = 0;
    answers['PUT /v1/content/sections/home-quote'] = ({ body }) => {
      quote = { id: 'home-quote', updatedAt: TIME((version += 1)), ...body };
      return Response.json(quote);
    };
    answers['GET /v1/content/sections'] = () =>
      Response.json({
        sections: [
          quote,
          { id: 'home-footer', isVisible: true, texts: { tagline: policy }, updatedAt: TIME(0) },
          { ...PRIVACY, texts: { body: policy } },
        ],
      });
    answers['PUT /v1/content/sections/privacy-policy'] = ({ body }) => {
      policy = (body.texts as { body: typeof policy }).body;
      return Response.json(contentSectionSchema.parse({ ...PRIVACY, ...body, updatedAt: TIME(1) }));
    };
  });

  it('switches a section without its unsaved texts', async () => {
    await open('content', 'Pages and text');
    await user.type(await screen.findByRole('textbox', { name: 'Title (English)' }), '!');
    await user.click(screen.getByRole('switch', { name: 'Show the section Quotation request' }));
    await waitFor(() =>
      expect(last('PUT /v1/content/sections/home-quote')).toMatchObject({
        isVisible: false,
        texts: { title: { en: 'Title' } },
      }),
    );
    expect(screen.getByRole('textbox', { name: 'Title (English)' })).toHaveValue('Title!');
    // The switch made a new version. That is no conflict with the own text
    await waitFor(() =>
      expect(
        screen.getByRole('switch', { name: 'Show the section Quotation request' }),
      ).not.toBeChecked(),
    );
    await user.click(screen.getAllByRole('button', { name: 'Save' })[0] as HTMLElement);
    await waitFor(() =>
      expect(last('PUT /v1/content/sections/home-quote')).toMatchObject({
        isVisible: false,
        texts: { title: { en: 'Title!' } },
        seenAt: TIME(1),
      }),
    );
    expect(screen.queryByRole('switch', { name: /Footer/ })).not.toBeInTheDocument();
  });

  it('offers the privacy page when both languages have a text', async () => {
    await open('content?tab=privacy', 'Pages and text');
    const isShown = await screen.findByRole('switch', { name: 'Show the privacy page' });
    expect(isShown).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Text (Arabic)' }), 'نص');
    await user.type(screen.getByRole('textbox', { name: 'Text (English)' }), 'Text');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(isShown).toBeEnabled());
  });

  it('edits the nested texts, lists and order of a template', async () => {
    const language = (name: string) => ({
      heroTitle: `${name} hero`,
      supplyPoints: ['One', 'Two'],
      parts: [
        { name: `${name} 1`, body: 'x' },
        { name: `${name} 2`, body: 'y' },
      ],
    });
    const content = {
      id: 'b',
      ar: language('ar'),
      en: language('en'),
      pictures: { repair: null },
      order: ['products', 'services', 'brands', 'support', 'quote', 'profile'],
      updatedAt: TIME(0),
    };
    answers['GET /v1/content/templates/b'] = () => Response.json(content);
    answers['PUT /v1/content/templates/b'] = () =>
      Response.json({ ...content, updatedAt: TIME(1) });
    await open('content?tab=template&template=b', 'Pages and text');
    const second = await screen.findByRole('group', { name: 'Motor part 2' });
    await user.type(within(second).getByRole('textbox', { name: 'Name (English)' }), '!');
    await user.type(
      screen.getByRole('textbox', { name: 'Supply points (English)' }),
      '{Enter}{Enter}Three',
    );
    await user.click(screen.getByRole('button', { name: 'Move Brands up' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(last('PUT /v1/content/templates/b')).toEqual({
        ar: content.ar,
        en: {
          ...content.en,
          supplyPoints: ['One', 'Two', 'Three'],
          parts: [content.en.parts[0], { name: 'en 2!', body: 'y' }],
        },
        pictures: { repair: null },
        order: ['products', 'brands', 'services', 'support', 'quote', 'profile'],
        seenAt: TIME(0),
      }),
    );
  });

  it('tries again from the start when the website could not be read', async () => {
    const works = answers['GET /v1/website'];
    answers['GET /v1/website'] = () => refuse(500, 'internal_error');
    await open('content?tab=template', 'Pages and text');
    const again = await screen.findByRole('button', { name: /try again/i });
    if (works) answers['GET /v1/website'] = works;
    const before = sent('GET /v1/website').length;
    await user.click(again);
    await waitFor(() => expect(sent('GET /v1/content/templates/a')).not.toHaveLength(0));
    expect(sent('GET /v1/website').length).toBeGreaterThan(before);
    expect(sent('GET /v1/content/templates/undefined')).toHaveLength(0);
  });

  it('lets an editor look at drafts and publish them', async () => {
    actAs('editor');
    hasChanges = true;
    await open('content', 'Pages and text');
    await user.click(await screen.findByRole('button', { name: 'Look before publishing' }));
    await screen.findByRole('dialog');
    await waitFor(() =>
      expect(last('POST /v1/website/preview-links')).toEqual({ template: 'a', draft: true }),
    );
  });
});

describe('settings', () => {
  it('sends empty fields as unknown and refuses an empty tax', async () => {
    const values = {
      name: 'PRIME IIS',
      fullNameAr: null,
      fullNameEn: 'Prime',
      phone: '+20223456789',
      whatsapp: null,
      email: null,
      salesEmail: null,
      website: null,
      addressAr: null,
      addressEn: null,
      logoMediaId: null,
      logoReversedMediaId: null,
      cardQrMode: 'digital_card',
      quoteCurrency: 'EGP',
      quoteTaxPercent: 14,
      quoteValidity: null,
      quotePaymentTerms: null,
      quoteConditions: null,
    };
    answers['GET /v1/settings/company'] = () =>
      Response.json({ values, logo: null, logoReversed: null, updatedAt: TIME(0) });
    answers['PUT /v1/settings/company'] = () =>
      refuse(422, 'validation_failed', { quoteTaxPercent: 'invalid_number' });
    await open('settings', 'Settings');
    await user.clear(await screen.findByRole('textbox', { name: 'Phone' }));
    const tax = screen.getByRole('spinbutton', { name: 'Tax %' });
    await user.clear(tax);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a number from 0 to 100.')).toBeVisible();
    expect(last('PUT /v1/settings/company')).toMatchObject({ phone: null, quoteTaxPercent: null });
  });
});
