import {
  mediaPageSchema,
  PICTURE_TYPES,
  UPLOAD_LIMIT_BYTES,
  uploadResultSchema,
  type PublicFolder,
} from '@prime/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError, sendFile } from '../../lib/api';
import { forgetSession } from '../../lib/query-client';
import { useSession } from '../session';
import { fileError } from './texts';

export const MEDIA_KEY = ['media'];
export type MediaFilter = { q: string; folder: PublicFolder | 'all'; page: number };
export const FIRST_PAGE: MediaFilter = { q: '', folder: 'all', page: 1 };

export function useMediaList({ q, folder, page }: MediaFilter) {
  return useQuery({
    queryKey: [...MEDIA_KEY, 'list', { q, folder, page }],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        page: String(page),
        ...(q ? { q } : {}),
        ...(folder === 'all' ? {} : { folder }),
      });
      return api(`/v1/media?${query}`, mediaPageSchema, { signal });
    },
    placeholderData: keepPreviousData,
  });
}

/** Waits until someone stops typing. */
export function useSettled(value: string, delay = 300): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** What the browser can already tell. The API checks everything again. */
export function checkFile(file: File): void {
  const refuse = (reason: string) => {
    throw new ApiError('validation_failed', reason, undefined, { file: reason });
  };
  if (!file.size) refuse('empty');
  if (file.size > UPLOAD_LIMIT_BYTES) refuse('too_large');
  if (!(PICTURE_TYPES as readonly string[]).includes(file.type)) refuse('type');
}

export type Upload = {
  key: number;
  name: string;
  state: 'waiting' | 'working' | 'done' | 'reused' | 'failed';
  /** From 0 to 1. */
  progress: number;
  error?: string;
};

/** Uploads one file after another, so a slow connection finishes each one sooner. */
export function useUploads() {
  const client = useQueryClient();
  const { language } = useSession();
  const [uploads, setUploads] = useState<Upload[]>([]);
  const nextKey = useRef(0);
  const queue = useRef(Promise.resolve());

  const change = (key: number, update: Partial<Upload>) =>
    setUploads((all) => all.map((item) => (item.key === key ? { ...item, ...update } : item)));

  async function run(key: number, file: File, folder: PublicFolder) {
    change(key, { state: 'working' });
    try {
      checkFile(file);
      const { reused } = await sendFile(
        'POST',
        `/v1/media?folder=${folder}`,
        uploadResultSchema,
        file,
        (progress) => change(key, { progress }),
      );
      change(key, { state: reused ? 'reused' : 'done', progress: 1 });
      await client.invalidateQueries({ queryKey: MEDIA_KEY });
    } catch (error) {
      change(key, { state: 'failed', error: fileError(error, language) });
      if (error instanceof ApiError && error.code === 'unauthenticated') forgetSession(client);
    }
  }

  return {
    uploads,
    isWorking: uploads.some(({ state }) => state === 'waiting' || state === 'working'),
    clear: () => setUploads([]),
    add(files: Iterable<File>, folder: PublicFolder) {
      for (const file of files) {
        const key = (nextKey.current += 1);
        setUploads((all) => [...all, { key, name: file.name, state: 'waiting', progress: 0 }]);
        queue.current = queue.current.then(() => run(key, file, folder));
      }
    },
  };
}
