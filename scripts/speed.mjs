// Measures the website like Google does: Lighthouse, mobile, the middle of several runs.
// Needs the built API and website on this machine, with the approved pictures, and an owner:
//   SPEED_EMAIL=… SPEED_PASSWORD=… CHROME_PATH=… node scripts/speed.mjs [runs]
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompressSync, constants } from 'node:zlib';

const execute = promisify(execFile);
/** Lighthouse sometimes misses the start of a page and asks to be run again. */
async function run(command, args, options, attempts = 4) {
  try {
    return await execute(command, args, options);
  } catch (error) {
    if (attempts === 1 || !String(error.stderr).includes('NO_NAVSTART')) throw error;
    return run(command, args, options, attempts - 1);
  }
}
const LIGHTHOUSE = 'lighthouse@13.9.1';
const API = 'http://127.0.0.1:4000/v1';
const WEB = 'http://localhost:5173';
const PORT = 5180;
const RUNS = Number(process.argv[2] ?? 5);
const TARGETS = { performance: 90, accessibility: 95, 'best-practices': 95, seo: 95 };

/** Cloudflare compresses texts, the local preview does not. */
const cloudflare = http.createServer(async (request, response) => {
  const answer = await fetch(WEB + request.url, { redirect: 'manual' });
  const headers = Object.fromEntries(answer.headers);
  let body = Buffer.from(await answer.arrayBuffer());
  delete headers['content-length'];
  delete headers['content-encoding'];
  delete headers['transfer-encoding'];
  if (/text|javascript|json|svg|xml/.test(headers['content-type'] ?? '')) {
    body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
    headers['content-encoding'] = 'br';
  }
  response.writeHead(answer.status, headers).end(body);
});

let cookie = '';
async function api(method, address, body) {
  const answer = await fetch(API + address, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Prime-Client': 'speed', Cookie: cookie },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!answer.ok) throw new Error(`${method} ${address}: ${answer.status}`);
  const set = answer.headers.getSetCookie().map((line) => line.split(';')[0]);
  if (set.length) cookie = set.join('; ');
  return answer.status === 204 ? null : answer.json();
}
const middle = (values) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];

const folder = await mkdtemp(path.join(tmpdir(), 'speed-'));
await new Promise((resolve) => cloudflare.listen(PORT, resolve));
let hasFailed = false;
try {
  await api('POST', '/auth/login', {
    email: process.env.SPEED_EMAIL,
    password: process.env.SPEED_PASSWORD,
  });
  const { active: before } = await api('GET', '/website');
  const switchTo = async (template) => {
    const { active } = await api('GET', '/website');
    if (active !== template) await api('POST', '/website/activate', { template, current: active });
    // The preview keeps a version for a second
    await new Promise((resolve) => setTimeout(resolve, 1500));
  };
  const rows = [];
  try {
    for (const template of ['a', 'b', 'c']) {
      await switchTo(template);
      for (const language of ['ar', 'en']) {
        const reports = [];
        for (let count = 0; count < RUNS; count += 1) {
          const file = path.join(folder, `${template}-${language}-${count}.json`);
          await run(
            'pnpm',
            [
              ...['dlx', LIGHTHOUSE, `http://localhost:${PORT}/${language}`, '--quiet'],
              ...['--output=json', `--output-path=${file}`],
              '--chrome-flags=--headless=new --no-sandbox',
            ],
            { maxBuffer: 1e8 },
          );
          reports.push(JSON.parse(await readFile(file, 'utf8')));
        }
        const scores = Object.fromEntries(
          Object.keys(TARGETS).map((key) => [
            key,
            Math.round(middle(reports.map(({ categories }) => categories[key].score)) * 100),
          ]),
        );
        const metric = (id) => middle(reports.map(({ audits }) => audits[id].numericValue));
        const row = {
          template: template.toUpperCase(),
          language,
          ...scores,
          'LCP s': (metric('largest-contentful-paint') / 1000).toFixed(2),
          'TBT ms': Math.round(metric('total-blocking-time')),
          CLS: metric('cumulative-layout-shift').toFixed(3),
          'KB in total': Math.round(metric('total-byte-weight') / 1024),
        };
        rows.push(row);
        console.log(JSON.stringify(row));
        if (Object.entries(TARGETS).some(([key, target]) => scores[key] < target)) hasFailed = true;
        const failed = Object.values(reports[0].audits).filter(
          ({ score, scoreDisplayMode }) =>
            score !== null && score < 0.9 && scoreDisplayMode !== 'informative',
        );
        console.log('  below 90:', failed.map(({ id }) => id).join(', ') || 'nothing');
      }
    }
  } finally {
    // Also after a failed measurement
    await switchTo(before);
  }
  console.table(rows);
  if (process.env.SPEED_REPORT) {
    await writeFile(process.env.SPEED_REPORT, JSON.stringify(rows, null, 2));
  }
} finally {
  cloudflare.close();
  await rm(folder, { recursive: true, force: true });
}
if (hasFailed) process.exitCode = 1;
