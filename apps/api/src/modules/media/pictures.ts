import { createHash } from 'node:crypto';
import { LARGEST_WIDTH, storedWidths } from '@prime/shared';
import sharp from 'sharp';
import { HttpError } from '../../http/errors';

const THUMBNAIL_WIDTH = 320;
const QUALITY = 82;
/** A small file can hold an enormous picture and fill the memory. Phones make up to 200 million. */
const MAX_PIXELS = 100_000_000;
/** Each picture needs a lot of memory while it is converted. */
const AT_ONCE = 2;

type FileType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif' | 'application/pdf';

/** Reads the type from the first bytes. The name and the browser can say anything. */
export function detectType(bytes: Buffer): FileType | null {
  const text = (from: number, to: number) => bytes.subarray(from, to).toString('latin1');
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (text(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  if (text(4, 8) === 'ftyp' && ['avif', 'avis'].includes(text(8, 12))) return 'image/avif';
  if (text(0, 5) === '%PDF-') return 'application/pdf';
  return null;
}

export const checksum = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
export const fileRefused = (reason: 'empty' | 'type' | 'damaged' | 'too_many_pixels') =>
  new HttpError('validation_failed', 'This file cannot be used', { file: reason });

let running = 0;
const waiting: (() => void)[] = [];
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) await new Promise<void>((resolve) => waiting.push(resolve));
  else running += 1;
  try {
    return await work();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  }
}

export type ProcessedPicture = {
  width: number;
  height: number;
  /** Smallest first. The last one is the full size. */
  versions: { width: number; body: Buffer }[];
  thumbnail: Buffer;
};

/**
 * Decodes the picture and saves it again as WebP in several widths. That drops location data,
 * camera data and anything hidden behind the picture.
 */
export async function processPicture(bytes: Buffer): Promise<ProcessedPicture> {
  if (!bytes.length) throw fileRefused('empty');
  if (!detectType(bytes)?.startsWith('image/')) throw fileRefused('type');
  const options = { failOn: 'error', limitInputPixels: MAX_PIXELS } as const;
  return inTurn(async () => {
    try {
      const { width = 0, height = 0 } = await sharp(bytes, {
        ...options,
        limitInputPixels: false,
      }).metadata();
      if (width * height > MAX_PIXELS) throw fileRefused('too_many_pixels');
      // Turned the right way up first, then reduced once, so every version starts from the same
      const { data, info } = await sharp(bytes, options)
        .rotate()
        .resize({ width: LARGEST_WIDTH, withoutEnlargement: true })
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      const raw = { width: info.width, height: info.height, channels: info.channels };
      const at = (size: number) =>
        sharp(data, { raw })
          .resize({ width: size, withoutEnlargement: true })
          .webp({ quality: QUALITY })
          .toBuffer();
      const versions = [];
      for (const size of storedWidths(info.width))
        versions.push({ width: size, body: await at(size) });
      return {
        width: info.width,
        height: info.height,
        versions,
        thumbnail: await at(THUMBNAIL_WIDTH),
      };
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw fileRefused('damaged');
    }
  });
}
