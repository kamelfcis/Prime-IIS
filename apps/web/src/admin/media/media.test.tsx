import { Button } from '@prime/design-system';
import { PERMISSION_KEYS, UPLOAD_LIMIT_BYTES, type MediaDetail, type Me } from '@prime/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../lib/query-client';
import { SessionContext } from '../session';
import { LibraryPicker } from './LibraryPicker';
import { MediaScreen } from './MediaScreen';

const ME: Me = {
  id: 'u1',
  email: 'owner@example.com',
  name: 'Test Owner',
  role: 'owner',
  permissions: PERMISSION_KEYS,
  language: 'ar',
  sidebar: 'expanded',
  mustChangePassword: false,
};
const ITEM: MediaDetail = {
  id: 'm1',
  url: 'https://assets.example.com/services/m1/a/1600.webp',
  thumbnailUrl: 'https://assets.example.com/services/m1/a/thumb.webp',
  sources: [{ width: 1600, url: 'https://assets.example.com/services/m1/a/1600.webp' }],
  filename: 'motor.jpg',
  folder: 'services',
  mimeType: 'image/webp',
  sizeBytes: 148_000,
  width: 1600,
  height: 1000,
  altAr: 'محرك',
  altEn: '',
  createdAt: '2026-12-30T00:00:00.000Z',
  uses: [],
};
let item: MediaDetail;
let total: number;
let asked: URL[];
let sent: { url: string; name: string }[];
/** Answers of the uploads, in order. */
let uploadAnswers: { status: number; body: unknown }[];

class FakeUpload {
  status = 0;
  responseText = '';
  withCredentials = false;
  upload: { onprogress?: (event: object) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  #url = '';
  open(_method: string, url: string) {
    this.#url = url;
  }
  setRequestHeader() {}
  send(file: File) {
    sent.push({ url: this.#url, name: file.name });
    this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 2 });
    const next = uploadAnswers.shift();
    queueMicrotask(() => {
      if (!next) {
        this.onerror?.();
        return;
      }
      this.status = next.status;
      this.responseText = JSON.stringify(next.body);
      this.onload?.();
    });
  }
}

beforeEach(() => {
  item = ITEM;
  total = 50;
  asked = [];
  sent = [];
  uploadAnswers = [];
  vi.stubGlobal('XMLHttpRequest', FakeUpload);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (address: string, init: RequestInit = {}) => {
      if (init.method === 'DELETE') return new Response(null, { status: 204 });
      const url = new URL(address);
      asked.push(url);
      return Response.json(
        url.pathname === '/v1/media'
          ? { items: [item], total, page: Number(url.searchParams.get('page')), pageSize: 24 }
          : item,
      );
    }),
  );
});
const show = (children: ReactNode) =>
  render(
    <QueryClientProvider client={createQueryClient()}>
      <SessionContext value={ME}>{children}</SessionContext>
    </QueryClientProvider>,
  );
const file = (name: string, type = 'image/jpeg', size = 10) => {
  const result = new File(['x'], name, { type });
  Object.defineProperty(result, 'size', { value: size });
  return result;
};
const lastList = () => asked.filter(({ pathname }) => pathname === '/v1/media').at(-1);

describe('uploads', () => {
  it('sends files one after another and explains each refusal', async () => {
    uploadAnswers = [
      { status: 201, body: { item: ITEM, reused: false } },
      { status: 200, body: { item: ITEM, reused: true } },
      {
        status: 422,
        body: {
          error: {
            code: 'validation_failed',
            message: 'x',
            requestId: 'r',
            fields: { file: 'damaged' },
          },
        },
      },
    ];
    show(<MediaScreen />);
    fireEvent.drop(screen.getByRole('group', { name: 'اختار صور' }), {
      dataTransfer: {
        files: [
          file('one.jpg'),
          file('two.jpg'),
          file('three.jpg'),
          file('page.pdf', 'application/pdf'),
          file('huge.jpg', 'image/jpeg', UPLOAD_LIMIT_BYTES + 1),
          file('offline.jpg'),
        ],
      },
    });
    const list = await screen.findByRole('region', { name: 'الرفع' });
    await screen.findByText('تعذّر الوصول إلى الـ API');
    const rows = within(list)
      .getAllByRole('listitem')
      .map((row) => row.textContent);
    expect(rows).toEqual([
      'one.jpgاترفعت',
      'two.jpgموجودة قبل كده',
      expect.stringContaining('الصورة فيها تلف'),
      expect.stringContaining('النوع ده مش مدعوم'),
      expect.stringContaining('أكبر من 15 ميجا'),
      expect.stringContaining('تعذّر الوصول'),
    ]);
    // The two hopeless ones never left the computer
    expect(sent.map(({ name }) => name)).toEqual([
      'one.jpg',
      'two.jpg',
      'three.jpg',
      'offline.jpg',
    ]);
    expect(sent[0]?.url).toContain('folder=website');
  });
});

describe('the library', () => {
  it('searches, filters and starts again at page one', async () => {
    show(<MediaScreen />);
    await userEvent.click(await screen.findByRole('button', { name: /التالي/ }));
    await vi.waitFor(() => expect(lastList()?.searchParams.get('page')).toBe('2'));
    await userEvent.type(screen.getByRole('searchbox'), 'محرك');
    await vi.waitFor(() =>
      expect(Object.fromEntries(lastList()?.searchParams ?? [])).toEqual({ page: '1', q: 'محرك' }),
    );
  });

  it('goes back when the last page is empty', async () => {
    show(<MediaScreen />);
    await userEvent.click(await screen.findByRole('button', { name: /التالي/ }));
    await vi.waitFor(() => expect(lastList()?.searchParams.get('page')).toBe('2'));
    await userEvent.click(await screen.findByRole('button', { name: 'افتح motor.jpg' }));
    await userEvent.click(await screen.findByRole('button', { name: 'امسح الصورة' }));
    total = 24;
    const question = await screen.findByRole('alertdialog');
    await userEvent.click(within(question).getByRole('button', { name: 'امسح الصورة' }));
    await vi.waitFor(() => expect(lastList()?.searchParams.get('page')).toBe('1'));
  });

  it('offers no way to delete a picture in use, and names the places', async () => {
    item = {
      ...ITEM,
      uses: [{ table: 'services', id: 's', nameAr: 'صيانة المحركات', nameEn: 'Motor maintenance' }],
    };
    show(<MediaScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'افتح motor.jpg' }));
    expect(await screen.findByText('صيانة المحركات')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'امسح الصورة' })).toBeNull();
    expect(screen.getByRole('button', { name: 'استبدل الصورة' })).toBeEnabled();
  });
});

it('the picker gives back the chosen picture', async () => {
  const onSelect = vi.fn();
  show(<LibraryPicker trigger={<Button>اختار</Button>} folder="services" onSelect={onSelect} />);
  await userEvent.click(screen.getByRole('button', { name: 'اختار' }));
  await userEvent.click(await screen.findByRole('button', { name: 'محرك' }));
  expect(onSelect).toHaveBeenCalledWith('m1', expect.objectContaining({ id: 'm1' }));
  expect(lastList()?.searchParams.get('folder')).toBe('services');
});
