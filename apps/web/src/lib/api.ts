import { apiErrorSchema, CLIENT_HEADER, FILE_NAME_HEADER, type ErrorCode } from '@prime/shared';
import { z } from 'zod';

const BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'unreachable' | 'unexpected_answer',
    message: string,
    readonly requestId?: string,
    /** Which form fields are wrong, and the code of the reason. */
    readonly fields: Record<string, string> = {},
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Calls the API and checks that the answer has the expected shape. */
export async function api<T>(
  path: string,
  schema: z.ZodType<T>,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${BASE_URL}${path}`, { credentials: 'include', ...init });
    text = await response.text();
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new ApiError('unreachable', 'The API cannot be reached');
  }
  return readAnswer(response, text, schema);
}

function readAnswer<T>(
  { ok, status }: { ok: boolean; status: number },
  text: string,
  schema: z.ZodType<T>,
): T {
  const body = parseJson(text);
  if (!ok) {
    const known = apiErrorSchema.safeParse(body);
    if (known.success) {
      const { code, message, requestId, fields, retryAfterSeconds } = known.data.error;
      throw new ApiError(code, message, requestId, fields, retryAfterSeconds);
    }
    throw new ApiError('unexpected_answer', `The API answered with status ${status}`);
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError('unexpected_answer', 'The API answer has an unexpected shape');
  }
  return result.data;
}

/** For answers without a body. */
export const noAnswer = z.null();

/** Sends a change to the API. */
export function send<T>(
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  schema: z.ZodType<T>,
  body: unknown = {},
): Promise<T> {
  return api(path, schema, {
    method,
    headers: { 'Content-Type': 'application/json', [CLIENT_HEADER]: 'web' },
    body: JSON.stringify(body),
  });
}

/** Sends one file. Uses XMLHttpRequest, because fetch cannot report the progress of an upload. */
export function sendFile<T>(
  method: 'POST' | 'PUT',
  path: string,
  schema: z.ZodType<T>,
  file: File,
  onProgress: (part: number) => void = () => {},
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(method, `${BASE_URL}${path}`);
    request.withCredentials = true;
    request.setRequestHeader(CLIENT_HEADER, 'web');
    request.setRequestHeader(FILE_NAME_HEADER, encodeURIComponent(file.name));
    request.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    request.upload.onprogress = ({ lengthComputable, loaded, total }) => {
      if (lengthComputable) onProgress(loaded / total);
    };
    request.onerror = () => reject(new ApiError('unreachable', 'The API cannot be reached'));
    request.onload = () => {
      const { status } = request;
      try {
        resolve(
          readAnswer({ ok: status >= 200 && status < 300, status }, request.responseText, schema),
        );
      } catch (error) {
        reject(error);
      }
    };
    request.send(file);
  });
}

/** Saves a file that the API makes. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', [CLIENT_HEADER]: 'web' },
      body: '{}',
    });
  } catch {
    throw new ApiError('unreachable', 'The API cannot be reached');
  }
  if (!response.ok) readAnswer(response, await response.text(), z.never());
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
