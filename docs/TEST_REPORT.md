# Test report

## Commands

| Command | Does |
|---|---|
| `pnpm check` | Formatting, linting, types, secret scan, unit and API tests, build |
| `pnpm test:e2e` | Browser tests against the built website and API. Run `pnpm build` first |

## Phase 01, 2026-12-29

| Check | Result |
|---|---|
| Unit and API tests | 34 of 34 passed |
| Browser tests, Chromium | 7 of 7 passed |
| Types, linting, formatting, build | Passed |
| Known vulnerabilities in production packages | None reported |

Everything above uses the real API and website builds. No database, storage or email service is involved yet, so there are no stand-ins.

**Also tried by hand**

| Case | Result |
|---|---|
| Wrong port setting | Stops with exit code 1 and names the setting |
| Port already in use | Logs the reason and stops |
| Stop signal on Linux | Finishes and exits with code 0 |
| API started from another folder | Works |
| `pnpm dev` | Website and API both answer |
| A planted key in a file | Secret scan fails and does not print the key |

A test found one fault, now fixed: a wildcard in `WEB_ORIGINS` gave an unclear crash message instead of naming the setting.

**Not tested:** running as a Windows service (Phase 11), browsers other than Chromium (Phase 10).

GitHub Actions results are on the pull request of each phase.
