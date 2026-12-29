# Known issues

| ID | Severity | Issue | Plan |
|---|---|---|---|
| K-02 | High | The repository is public | Owner's choice for now (D-01). No server details, customer data or secrets are committed, and no runner is installed until it is private |
| K-03 | Medium | Real Turso and Resend tests cannot run from the development workspace | GitHub Actions with test secrets |
| K-04 | Medium | Turso Free keeps one day of restore history | Daily export to private storage, Phase 11 |
| K-05 | Medium | Company profile PDFs contain placeholders | Client data, M1. The API will refuse to activate a version that still has [brackets] |
| K-06 | Medium | The mobile menu, collapsed sidebar and wide-screen layout are new designs | Built in Phase 02, waiting for approval |
| K-07 | Medium | Missing dashboard screens have no approved design | Shown for approval in their phase |
| K-08 | Low | Linktree's WhatsApp links lack the country code | Client edits Linktree |
| K-09 | Low | The LinkedIn link is a personal profile | Client decides |
| K-10 | Low | B's motor frames are 1.4 MB | Load on demand, Phase 06 |
| K-11 | Low | Prices of external services can change | Check again in Phase 11 |
| K-12 | Medium | The website's shared script is 478 KB (153 KB compressed) before any template | Split and measure in Phase 06 |
| K-13 | Low | Each horizontal logo SVG is 31 KB (11 KB compressed), partly embedded origin data | Serve through R2 with long caching, Phase 05 |
