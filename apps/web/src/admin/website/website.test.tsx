import { PERMISSION_KEYS, ROLES, type Me, type WebsiteStatus } from '@prime/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, expect, it, vi } from 'vitest';
import { routes } from '../../app/routes';
import { createQueryClient } from '../../lib/query-client';
import { SessionContext } from '../session';
import { Preview } from './PreviewDialog';

const OWNER: Me = {
  id: 'u1',
  email: 'owner@example.com',
  name: 'Test Owner',
  role: 'owner',
  permissions: PERMISSION_KEYS,
  language: 'en',
  sidebar: 'expanded',
  mustChangePassword: false,
};
const template = (id: 'a' | 'b' | 'c', nameEn: string) => ({
  id,
  nameEn,
  nameAr: `قالب ${id}`,
  descriptionAr: 'وصف',
  descriptionEn: 'Description',
});
let status: WebsiteStatus;
let me: Me;
let calls: { name: string; body: unknown }[];
let isRefused: boolean;
let expiresAt: string;

beforeEach(() => {
  me = OWNER;
  calls = [];
  isRefused = false;
  expiresAt = '2026-12-30T01:00:00.000Z';
  status = {
    active: 'a',
    previous: null,
    templates: [
      template('a', 'Corporate'),
      template('b', 'Cinematic'),
      template('c', 'Technology'),
    ],
    history: [],
    publishedAt: '2026-12-30T00:00:00.000Z',
    hasChanges: false,
    isLive: true,
  };
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const name = `${init.method ?? 'GET'} ${new URL(url).pathname}`;
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (init.method === 'POST') calls.push({ name, body });
    if (name === 'GET /v1/auth/me') return Response.json(me);
    if (name === 'GET /v1/website') return Response.json(status);
    if (name === 'POST /v1/website/preview-links') {
      return Response.json({
        token: `${body.template}.1.x`,
        expiresAt,
      });
    }
    if (isRefused) {
      return Response.json(
        { error: { code: 'conflict', message: 'x', requestId: 'r' } },
        { status: 409 },
      );
    }
    if (name === 'POST /v1/website/publish') {
      status = { ...status, hasChanges: false };
      return new Response(null, { status: 204 });
    }
    const to = name.endsWith('restore') ? status.previous : body.template;
    status = {
      ...status,
      active: to,
      previous: status.active,
      history: [
        {
          id: 'h1',
          from: status.active,
          to,
          reason: name.endsWith('restore') ? 'restore' : 'activate',
          actorName: 'Test Owner',
          at: '2026-12-30T00:10:00.000Z',
        },
      ],
    };
    return Response.json(status);
  });
});
async function open() {
  const router = createMemoryRouter(routes, { initialEntries: ['/admin/templates'] });
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { name: 'Corporate' });
}
const card = (name: string) =>
  within(screen.getByRole('heading', { name }).closest('li') as HTMLElement);

it('asks before it activates, and shows the result', async () => {
  await open();
  expect(card('Corporate').getByText('Visitors see this')).toBeVisible();
  expect(card('Corporate').queryByRole('button', { name: /Activate/ })).not.toBeInTheDocument();
  await userEvent.click(card('Cinematic').getByRole('button', { name: 'Activate Cinematic' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Activate Cinematic?' });
  expect(calls).toEqual([]);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Activate' }));
  expect(await card('Cinematic').findByText('Visitors see this')).toBeVisible();
  expect(calls).toEqual([
    { name: 'POST /v1/website/activate', body: { template: 'b', current: 'a' } },
  ]);
});

it('goes back to the template before', async () => {
  status = { ...status, active: 'b', previous: 'a' };
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Go back to Corporate' }));
  const dialog = screen.getByRole('alertdialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Go back to Corporate' }));
  expect(await card('Corporate').findByText('Visitors see this')).toBeVisible();
  expect(calls[0]).toEqual({ name: 'POST /v1/website/restore', body: { current: 'b' } });
});

it('says so when someone else was faster', async () => {
  isRefused = true;
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Activate Cinematic' }));
  await userEvent.click(screen.getByRole('button', { name: 'Activate' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Someone else may have changed it');
});

it('previews in both languages without changing anything', async () => {
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Preview of Technology' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Preview of Technology' }));
  const link = await dialog.findByRole('link', { name: 'Open in a page' });
  expect(link).toHaveAttribute('href', '/en?preview=c.1.x');
  await userEvent.click(dialog.getByRole('button', { name: 'العربية' }));
  expect(link).toHaveAttribute('href', '/ar?preview=c.1.x');
  expect(calls.map(({ name }) => name)).toEqual(['POST /v1/website/preview-links']);
});

it('publishes changes, for those who may', async () => {
  status = { ...status, hasChanges: true };
  await open();
  await userEvent.click(screen.getByRole('button', { name: 'Publish changes' }));
  await vi.waitFor(() =>
    expect(
      screen.queryByText('Some changes are not visible to visitors yet'),
    ).not.toBeInTheDocument(),
  );
});

it('lets an editor publish, but not switch', async () => {
  me = { ...OWNER, role: 'editor', permissions: [...ROLES.editor.permissions] };
  status = { ...status, active: 'b', previous: 'a', hasChanges: true };
  await open();
  expect(screen.getByRole('button', { name: 'Publish changes' })).toBeVisible();
  expect(screen.getAllByRole('button', { name: /^Preview of/ })).toHaveLength(3);
  expect(screen.queryByRole('button', { name: /Activate|Go back/ })).not.toBeInTheDocument();
});

it('tells when the website still updates', async () => {
  status = { ...status, isLive: false };
  await open();
  expect(screen.getByText(/still updating/)).toBeVisible();
});

it('renews an expired link when an open preview loads again', async () => {
  const client = createQueryClient();
  const show = (version: string) => (
    <QueryClientProvider client={client}>
      <SessionContext value={me}>
        <Preview draft template={template('a', 'Corporate')} version={version} />
      </SessionContext>
    </QueryClientProvider>
  );
  const links = () => calls.filter(({ name }) => name.endsWith('/preview-links')).length;
  const { rerender } = render(show('1'));
  const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  await screen.findByRole('link');
  expect(links()).toBe(1);
  expiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
  rerender(show('2'));
  await vi.waitFor(() => expect(links()).toBe(2));
  await pause();
  rerender(show('3'));
  await pause();
  expect(links()).toBe(2);
});
