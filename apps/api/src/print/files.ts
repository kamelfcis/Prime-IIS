import { existsSync, readFileSync } from 'node:fs';

/** Beside the finished program, or in the source tree during development and tests. */
export function readPrintFile(name: string, source: string): Buffer {
  const built = new URL(`./print/${name}`, import.meta.url);
  return readFileSync(
    existsSync(built) ? built : new URL(`../../../../${source}`, import.meta.url),
  );
}
