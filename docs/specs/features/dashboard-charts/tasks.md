# Dashboard Charts Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement with `tlc-spec-driven` and follow its Execute flow and Critical Rules.

**Status**: Approved
**Approved**: 2026-11-17 - user: "Aprovo as tarefas"
**Build**: `pnpm exec tsc --noEmit; pnpm run build; pnpm exec oxfmt --check backend/server/api.ts frontend/src/lib/api.ts`
**Run backend**: `node --import tsx --test --test-reporter=tap backend/tests/dashboard-charts.test.mjs`
**Run client**: `node --import tsx --test --test-reporter=tap frontend/tests/api.test.mjs`
**Run dates**: `node --import tsx --test --test-reporter=tap frontend/tests/dashboard-charts.test.mjs`

## Test Coverage Matrix

> Based on `docs/AGENTS.md`, `package.json`, `backend/tests/admission-api.test.mjs`
> and `frontend/tests/api.test.mjs`. Tests use synthetic data.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Chart API | integration | Group dates and clinics; filters, zero clinics, invalid dates, bounds and authorization | `backend/tests/dashboard-charts.test.mjs` | Run backend |
| API client | unit | Query, result and errors | `frontend/tests/api.test.mjs` | Run client |
| Chart date rules | unit | Defaults, partial dates, leap dates, bounds, reversed range, zero days | `frontend/tests/dashboard-charts.test.mjs` | Run dates |
| Dashboard | e2e browser walk | Charts, filters, empty, long range, loading, errors, CSV and summary | `frontend/src/components/Dashboard.tsx` | Browser walk with synthetic fixtures |
| Documentation | none | Explain chart periods and source | `docs/api-pacientes.md` | Build and review |

## Gate Check Commands

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | Unit changes | Applicable Run and build. |
| Full | API and dashboard | Run existing applicable backend, client and dates tests and build; browser walk for dashboard. |
| Build | Documentation | Build and document review. |

## Execution Plan

### Phase 1: Restore charts

```
T1 → T2 → T3 → T4 → T5
```

## Task Breakdown

### T1: Add daily aggregation API

**What**: Expose authenticated, bounded daily counts per clinic without patient details.
**Where**: `backend/server/api.ts`
**Depends on**: None
**Reuses**: Existing date parsing, admission filters and authorization.
**Requirement**: DCHART-02, DCHART-08, DCHART-16

**Done when**:

- [x] Integration tests assert counts by date and clinic, filters, invalid range, 366-day bound and authentication; at least 4 named tests pass.
- [x] Backend tests and build pass with isolated fixtures.

**Tests**: integration
**Gate**: full
**Commit**: `feat(api): aggregate daily admissions by clinic`

### T2: Add chart API client

**What**: Add a typed request for daily aggregate data.
**Where**: `frontend/src/lib/api.ts`
**Depends on**: T1
**Reuses**: Existing request and API error handling.
**Requirement**: DCHART-02, DCHART-08, DCHART-13

**Done when**:

- [x] Client test asserts path, filters, response and error; at least 10 client tests pass.
- [x] Run client and build pass.

**Tests**: unit
**Gate**: quick
**Commit**: `feat(frontend): fetch daily admission counts`

### T3: Add chart date and series rules

**What**: Implement and test calendar window and zero-filled chart series.
**Where**: `frontend/src/lib/dashboard-charts.ts`
**Depends on**: T2
**Reuses**: Typed aggregate response from the API client.
**Requirement**: DCHART-03, DCHART-04, DCHART-05, DCHART-06, DCHART-07, DCHART-09, DCHART-11

**Done when**:

- [x] Tests cover both dates, both partial dates, today default, inclusive bound, reversed dates, leap day and zero filling; at least 4 named tests pass.
- [x] Run dates and build pass.

**Tests**: unit
**Gate**: quick
**Commit**: `feat(frontend): prepare daily chart series`

### T4: Restore dashboard charts

**What**: Display daily charts with independent loading, errors and filter handling.
**Where**: `frontend/src/components/Dashboard.tsx`
**Depends on**: T3
**Reuses**: Current dashboard, filters, summary and prior SVG chart.
**Requirement**: DCHART-01, DCHART-03, DCHART-04, DCHART-05, DCHART-06, DCHART-07, DCHART-08, DCHART-09, DCHART-10, DCHART-11, DCHART-12, DCHART-13, DCHART-14, DCHART-15

**Done when**:

- [x] Browser walk exercises charts, exact values, all date and clinic filters, zero days, long/reversed ranges, empty, loading and error states.
- [x] Existing summary and CSV remain available with their current filters.
- [x] Full gate passes using synthetic fixtures.

**Tests**: e2e
**Gate**: full
**Commit**: `feat(frontend): restore daily admission charts`

### T5: Document charts

**What**: Describe daily chart source and date limits.
**Where**: `docs/api-pacientes.md`
**Depends on**: T4
**Reuses**: Existing API reference.
**Requirement**: DCHART-03, DCHART-04, DCHART-09

**Done when**:

- [x] Documentation accurately describes chart endpoint, periods and limits.
- [x] Build and document review pass.

**Tests**: none
**Gate**: build
**Commit**: `docs(api): document daily admission charts`

## Checks

**C1** - Daily charts appear for each available clinic (DCHART-01, AC 1).
Proof: walk - view daily charts for multiple clinics from a synthetic API fixture.

**C2** - Admissions count on their admission date regardless of status (DCHART-02, AC 2).
Proof: run backend | `ok 1 - aggregates daily admissions for each clinic`

**C3** - Two dates form an inclusive range (DCHART-03, AC 3).
Proof: run backend | `ok 1 - aggregates daily admissions for each clinic`

**C4** - Blank dates select today and preceding 29 days (DCHART-04, AC 4).
Proof: run dates | `ok 1 - resolves chart periods`

**C5** - Initial date alone selects 30 days forward (DCHART-05, AC 5).
Proof: run dates | `ok 1 - resolves chart periods`

**C6** - Final date alone selects 30 days backward (DCHART-06, AC 6).
Proof: run dates | `ok 1 - resolves chart periods`

**C7** - Missing days show zero (DCHART-07, AC 7).
Proof: walk - inspect zero-valued chart points between fixture admissions.

**C8** - Clinic filter shows only the selected chart (DCHART-08, AC 8).
Proof: walk - select one clinic and inspect displayed chart and query.

**C9** - Over 366 inclusive days shows a chart limit message (DCHART-09, AC 9).
Proof: walk - select a 367-day period and inspect the chart message.

**C10** - Long periods do not change summary and CSV behavior (DCHART-10, AC 10).
Proof: walk - inspect summary and export under an overlong chart period.

**C11** - Reversed dates display an error without charts (DCHART-11, AC 11).
Proof: walk - select reversed dates and inspect the chart error.

**C12** - Pending chart requests show loading instead of stale data (DCHART-12, AC 12).
Proof: walk - hold a chart request and inspect the loading state.

**C13** - Chart request failures are explicit and show no stale data (DCHART-13, AC 13).
Proof: walk - simulate a failed chart request and inspect error and missing chart.

**C14** - No clinics yields an empty-chart state (DCHART-14, AC 14).
Proof: walk - return no clinics and inspect the empty-chart state.

**C15** - Existing summary, filters and CSV continue to work (DCHART-15, AC 15).
Proof: walk - change filters and inspect summary and exported CSV.

**C16** - Chart API requires authentication (DCHART-16, AC 16).
Proof: run backend | `ok 4 - rejects unauthenticated chart requests`

**C17** - Date bounds and zero-filled series are testable (DCHART-07, DCHART-09, DCHART-11, AC 7).
Proof: run dates | `ok 2 - fills missing days with zero`

**C18** - The chart client sends filters and parses the response (DCHART-02, DCHART-08, AC 2).
Proof: run client | `ok 10 - requests daily admission counts`

## Handoff

**Settled mid-build:** none.
**Dispatched:** independent Verifier at HEAD `c2b1beb`, returned FAIL with two findings.
**Walked:** P1 - opened Painel against a browser-mocked API. Two charts appeared; the default query used the local 30-day window. With 2024-02-28 through 2024-03-01, Centro showed 0, 3, 0 including leap day; selecting Norte showed only its zero chart and sent its clinic and date filters. A 367-day period showed the limit while the summary request retained the full range. The CSV button remained enabled and produced a synthetic CSV blob and filename; the browser did not expose a download event, so file delivery was not verified. Reversed dates showed an error. A delayed request showed loading without charts, a failed request showed its error without charts, and an empty response showed the empty state. A MutationObserver monitored the filter transition with a delayed response and observed no prior-period chart. Period rules including partial dates were also tested independently. No real records were accessed or changed.

## Phase Execution Map

```
Phase 1: T1 → T2 → T3 → T4 → T5
```
