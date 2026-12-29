import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cleanFilename, keysOf } from '../src/modules/media/library';
import { detectType, processPicture } from '../src/modules/media/pictures';

const plain = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#f97316' } });

describe('processPicture', () => {
  it('makes smaller versions and never enlarges', async () => {
    const big = await processPicture(await plain(3000, 1500).jpeg().toBuffer());
    expect(big.versions.map(({ width }) => width)).toEqual([480, 960, 1600, 2400]);
    expect(big).toMatchObject({ width: 2400, height: 1200 });
    const small = await processPicture(await plain(300, 200).png().toBuffer());
    expect(small.versions.map(({ width }) => width)).toEqual([300]);
    for (const { width, body } of [...big.versions, ...small.versions]) {
      expect(await sharp(body).metadata()).toMatchObject({ format: 'webp', width });
    }
    expect((await sharp(small.thumbnail).metadata()).width).toBe(300);
  });

  it('removes location data and turns the picture the right way up', async () => {
    const photo = await plain(400, 200)
      .jpeg()
      .withExif({ IFD0: { Copyright: 'hidden-owner' }, IFD3: { GPSLatitudeRef: 'N' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const before = await sharp(photo).metadata();
    expect(before.orientation).toBe(6);
    const { width, height, versions } = await processPicture(photo);
    expect([width, height]).toEqual([200, 400]);
    const after = await sharp(versions[0]?.body).metadata();
    expect(after.exif).toBeUndefined();
    expect(after.orientation).toBeUndefined();
  });

  it('keeps transparency', async () => {
    const logo = await sharp({
      create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const { versions } = await processPicture(logo);
    expect((await sharp(versions[0]?.body).stats()).isOpaque).toBe(false);
  });

  it.each(['png', 'webp', 'avif', 'jpeg'] as const)('reads %s', async (format) => {
    const bytes = await plain(40, 30).toFormat(format).toBuffer();
    expect(detectType(bytes)).toBe(`image/${format}`);
    expect((await processPicture(bytes)).width).toBe(40);
  });

  it('refuses everything else, and says why', async () => {
    const jpeg = await plain(800, 600).jpeg().toBuffer();
    // A picture of 144 million points in a few kilobytes
    const bomb = await plain(12_000, 12_000).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.length).toBeLessThan(1_000_000);
    const cases: [Buffer, string][] = [
      [Buffer.alloc(0), 'empty'],
      [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'), 'type'],
      [Buffer.from('%PDF-1.7'), 'type'],
      [Buffer.from('MZ program'), 'type'],
      [jpeg.subarray(0, jpeg.length / 2), 'damaged'],
      [Buffer.concat([jpeg.subarray(0, 20), Buffer.from('<script>')]), 'damaged'],
      [bomb, 'too_many_pixels'],
    ];
    for (const [bytes, reason] of cases) {
      await expect(processPicture(bytes), reason).rejects.toMatchObject({
        fields: { file: reason },
      });
    }
  });
});

it.each([
  ['C:\\Users\\Mona\\motor.jpg', 'motor.jpg'],
  ['../../etc/passwd', 'passwd'],
  ['صورة المحرك.png', 'صورة المحرك.png'],
  ['evil\u202egnp.exe\r\n', 'evilgnp.exe'],
  ['', 'picture'],
])('cleans the name %j', (name, clean) => {
  expect(cleanFilename(name)).toBe(clean);
});

it('knows every file of a picture', () => {
  const row = { objectKey: 'services/x/abc/1000.webp', thumbKey: 'services/x/abc/thumb.webp' };
  expect(keysOf({ ...row, width: 1000 })).toEqual([
    'services/x/abc/480.webp',
    'services/x/abc/960.webp',
    'services/x/abc/1000.webp',
    'services/x/abc/thumb.webp',
  ]);
});
