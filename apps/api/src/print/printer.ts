import { chromium, type Browser } from 'playwright-core';

/** Makes PDF files from pages. Arabic is shaped by the browser and stays real text. */
export type Printer = {
  print: (html: string) => Promise<Buffer>;
  close: () => Promise<void>;
};

const LIMIT_MS = 30_000;
/** An idle browser takes about 150 MB, so it does not stay open. */
const IDLE_MS = 60_000;

export function createPrinter(executablePath: string): Printer {
  let browser: Promise<Browser> | null = null;
  let idle: NodeJS.Timeout | undefined;
  // One file at a time, to limit memory
  let queue: Promise<unknown> = Promise.resolve();

  async function open(): Promise<Browser> {
    const current = await browser?.catch(() => null);
    if (current?.isConnected()) return current;
    browser = chromium.launch({ executablePath, timeout: LIMIT_MS });
    return browser;
  }
  async function close(): Promise<void> {
    clearTimeout(idle);
    const current = browser;
    browser = null;
    await (await current?.catch(() => null))?.close();
  }
  async function printNow(html: string): Promise<Buffer> {
    clearTimeout(idle);
    const context = await (
      await open()
    ).newContext({
      // The documents hold text that customers typed. It can neither run nor load anything
      javaScriptEnabled: false,
      offline: true,
    });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(LIMIT_MS);
      await page.route('**/*', (route) => route.abort());
      await page.setContent(html, { waitUntil: 'load' });
      return await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
    } finally {
      await context.close().catch(() => {});
      idle = setTimeout(() => void close(), IDLE_MS);
      idle.unref();
    }
  }
  return {
    print(html) {
      const job = queue.then(() => printNow(html));
      queue = job.catch(() => {});
      return job;
    },
    close,
  };
}
