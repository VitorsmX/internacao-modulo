# Admission Edit Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement with the `tlc-spec-driven` skill and follow its Execute flow and
Critical Rules. If the skill cannot be activated, stop.

**Status**: Approved
**Approved**: 2026-11-17 - user: "Aprovo as tarefas"
**Build**: `pnpm exec tsc --noEmit; pnpm run build; pnpm exec oxfmt --check frontend/src/lib/api.ts`
**Run client**: `node --import tsx --test --test-reporter=tap frontend/tests/api.test.mjs`
**Run admission**: `node --import tsx --test --test-reporter=tap backend/tests/admission-edit.test.mjs`

## Test Coverage Matrix

> Generated from `docs/AGENTS.md`, `package.json`, `frontend/tests/api.test.mjs`
> and `backend/tests/admission-api.test.mjs`. The repository uses Node's test
> runner; use isolated fixtures and do not modify real patient records.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| API client | unit | Exact admission PATCH path, five fields, returned response and HTTP error | `frontend/tests/api.test.mjs` | Run client |
| Admission update route | integration | Update selected record, both status transitions, date validation, missing record and authorization | `backend/tests/admission-edit.test.mjs` | Run admission |
| Patient list screen | e2e browser walk | Controls, initialization, cancellation, all fields, both status transitions, validation, errors, pending state, filters and multiple admissions | `frontend/src/components/Pacientes.tsx` | Browser walk with isolated API fixture |
| Documentation | none | Document editing behavior and limitations | `docs/api-pacientes.md` | Build and document review |

## Gate Check Commands

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | API client change | Run client and build. |
| Full | Screen and admission route integration tests | Run client, Run admission and build; perform browser walk. |
| Build | Documentation | Build and document review. |

## Execution Plan

### Phase 1: Admission editing

```
T1 → T2 → T3
```

## Task Breakdown

### T1: Connect the admission update client

**What**: Add a typed client function for admission updates.
**Where**: `frontend/src/lib/api.ts`
**Depends on**: None
**Reuses**: Existing `send` and `ApiError` handling.
**Requirement**: ADMEDIT-03, ADMEDIT-09, ADMEDIT-14

**Done when**:

- [x] Tests assert the exact PATCH ID, five editable fields, response and error.
- [x] Run client has at least 9 passing tests and the quick gate passes.

**Tests**: unit
**Gate**: quick
**Commit**: `feat(frontend): connect admission updates`

### T2: Edit admission details in the patient list

**What**: Add a separate admission editor to the existing list component.
**Where**: `frontend/src/components/Pacientes.tsx`
**Depends on**: T1
**Reuses**: Current list, filters, clinic options, error handling and admission registration rules.
**Requirement**: ADMEDIT-01, ADMEDIT-02, ADMEDIT-03, ADMEDIT-04, ADMEDIT-05, ADMEDIT-06, ADMEDIT-07, ADMEDIT-08, ADMEDIT-09, ADMEDIT-10, ADMEDIT-11, ADMEDIT-12, ADMEDIT-13, ADMEDIT-14

**Done when**:

- [x] The separate action initializes the five fields and cancellation leaves persisted values unchanged.
- [x] Valid edits update only the selected admission, refresh current filters and page, and preserve patient editing.
- [x] Missing, inconsistent and overlong values are rejected; failed requests retain drafts; pending saves cannot be repeated.
- [x] Integration tests exercise actual PATCH route behavior, authorization, error cases and selected-record isolation using fake Prisma; Run admission has at least 4 named passing tests.
- [x] The browser walk exercises every specified control and state with isolated fixtures and the full gate passes.

**Tests**: e2e and integration
**Gate**: full
**Commit**: `feat(frontend): edit admission details`

### T3: Document admission editing

**What**: Describe admission editing, validation, reversal and concurrency limitations.
**Where**: `docs/api-pacientes.md`
**Depends on**: T2
**Reuses**: Existing admission API reference.
**Requirement**: ADMEDIT-04, ADMEDIT-05, ADMEDIT-07

**Done when**:

- [x] Documentation matches implemented update behavior and its limits.
- [x] Build and document review pass.

**Tests**: none
**Gate**: build
**Commit**: `docs(api): explain admission editing`

## Checks

**C1** - Admission edit initializes all five fields (ADMEDIT-01, AC 1).
Proof: walk - open the separate admission editor and compare all fields with the selected fixture.

**C2** - Cancel discards the admission draft (ADMEDIT-02, AC 2).
Proof: walk - modify the fields, cancel and inspect the unchanged admission.

**C3** - Update sends the selected ID and all five fields (ADMEDIT-03, AC 3).
Proof: run client | `ok 8 - sends all admission fields in an update`

**C4** - Alta persists the discharge date and optional type (ADMEDIT-04, AC 4).
Proof: run admission | `ok 1 - updates the selected admission and records discharge`

**C5** - Reversal clears both discharge fields (ADMEDIT-05, AC 5).
Proof: walk - switch an existing Alta admission to Internado, save and inspect both null PATCH fields and the refreshed row.

**C6** - A missing clinic or admission date is rejected without sending (ADMEDIT-06, AC 6).
Proof: walk - attempt to save without a clinic and without an admission date and inspect error and requests.

**C7** - A missing or earlier discharge date is rejected without sending (ADMEDIT-07, AC 7).
Proof: walk - attempt to save Alta without a discharge date and with an earlier date and inspect error and requests.

**C8** - Discharge type longer than 100 characters is rejected (ADMEDIT-08, AC 8).
Proof: walk - attempt to enter and save a discharge type longer than 100 characters and inspect validation and requests.

**C9** - Failed saves show errors and retain the draft (ADMEDIT-09, AC 9).
Proof: walk - reject an update and inspect the error, draft and unchanged fixture.

**C10** - Pending saves cannot be repeated (ADMEDIT-10, AC 10).
Proof: walk - hold the update request open and inspect the save action.

**C11** - Successful edits refresh the active filtered paginated list (ADMEDIT-11, AC 11).
Proof: walk - save an admission on page 2 with active filters and inspect the returned row and reload request.

**C12** - Only the selected admission changes (ADMEDIT-12, AC 12).
Proof: run admission | `ok 1 - updates the selected admission and records discharge`

**C13** - Patient-data editing remains available separately (ADMEDIT-13, AC 13).
Proof: walk - use the patient-data action independently of admission editing.

**C14** - Admission updates require authentication (ADMEDIT-14, AC 14).
Proof: run admission | `ok 4 - rejects unauthenticated admission updates`

**C15** - The API rejects invalid discharge dates (ADMEDIT-07, AC 7).
Proof: run admission | `ok 3 - rejects inconsistent admission dates`

**C16** - API errors remain visible to the client (ADMEDIT-09, AC 9).
Proof: run client | `ok 9 - preserves admission update errors`

**C17** - The API persists cleared discharge fields on reversal (ADMEDIT-05, AC 5).
Proof: run admission | `ok 2 - reverses discharge and clears its fields`

## Handoff

**Settled mid-build:** none.
**Dispatched:** independent Verifier at HEAD `edf79c5`, returned FAIL with two evidence findings.
**Walked:** P1 - in Pacientes with an isolated browser API fixture, opened admission 1 of two admissions for the same patient; checked initial fields, cancelled and separately opened patient editing. Blank clinic and admission date, missing or earlier discharge date and 101-character type showed errors without a PATCH. A simulated HTTP 500 retained the draft and left fixture values unchanged. A held request disabled saving. A successful discharge on page 2 retained search, clinic and date filters in the reload request; only admission 1 changed. Reopened it, corrected clinic, admission date and discharge date, then reverted to Internado and observed null discharge fields and the refreshed row. The browser API is mocked; route tests use fake Prisma. No real patient records were changed.

## Phase Execution Map

```
Phase 1: T1 → T2 → T3
```
