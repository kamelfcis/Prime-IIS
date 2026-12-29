# Progress

| Phase | Status |
|---|---|
| 00 Discovery and architecture | **AWAITING APPROVAL** |
| 01 to 12 | NOT STARTED |

## Phase 00 report

**Summary.** The design folder was inspected, the templates and dashboard were measured, and the architecture, database draft, plan and acceptance criteria were written. No application code was written.

| Item | Detail |
|---|---|
| Created | The documents listed in the [README](../README.md), `docs/schema/`, `docs/evidence/` |
| Modified | Nothing in the original design folder |
| Architecture decisions | D-20 to D-28 in [DECISIONS](DECISIONS.md) |

**Tests run**

| Test | Result |
|---|---|
| Database draft on local libSQL, valid and invalid writes | 27 of 27 passed ([output](evidence/schema-check.txt)) |
| Website prototypes, 6 pages x 11 widths, sideways scrolling | None in 66 cases |
| Dashboard prototype, 11 screens x 6 widths, sideways scrolling | None in 66 cases |
| Accessibility scan of the prototypes | Findings in [RESPONSIVE_REPORT](RESPONSIVE_REPORT.md) |
| Type checking, linting, build | Not applicable, no code |

**Acceptance criteria:** all 6 passed, see [ACCEPTANCE_CRITERIA](ACCEPTANCE_CRITERIA.md).

**Security.** The repository is public and should be private before Phase 01.

**Not checked:** the draft on Turso, the state of the server, and what runs on the `primeiis.com` domain.

**Blockers for Phase 01:** D-01.

**Next:** Phase 01, project foundation.
