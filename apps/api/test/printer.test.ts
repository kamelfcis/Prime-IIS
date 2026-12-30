import type { Browser } from 'playwright-core';
import { expect, it, vi } from 'vitest';
import { createPrinter } from '../src/print/printer';

/** A browser whose pages answer as the test wants. */
const fakeBrowser = (pdf: () => Promise<Buffer>) => {
  const page = {
    setDefaultTimeout: () => {},
    route: async () => {},
    setContent: async () => {},
    pdf,
  };
  return {
    isConnected: () => true,
    close: vi.fn(async () => {}),
    newContext: async () => ({ newPage: async () => page, close: async () => {} }),
  };
};

it('gives up on a browser that hangs, and prints the next file with a new one', async () => {
  const stuck = fakeBrowser(() => new Promise(() => {}));
  const good = fakeBrowser(async () => Buffer.from('%PDF-'));
  const launch = vi.fn().mockResolvedValueOnce(stuck).mockResolvedValueOnce(good);
  const printer = createPrinter('x', {
    limitMs: 50,
    launch: launch as unknown as () => Promise<Browser>,
  });
  const [first, second] = [printer.print('a'), printer.print('b')];
  await expect(first).rejects.toThrow('too long');
  expect((await second).toString()).toBe('%PDF-');
  expect(stuck.close).toHaveBeenCalled();
  await printer.close();
});
