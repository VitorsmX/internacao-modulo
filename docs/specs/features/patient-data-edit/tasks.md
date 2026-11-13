# Patient Data Edit Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement with the `tlc-spec-driven` skill and follow its Execute flow and Critical Rules. If the skill cannot be activated, stop.

**Status**: Approved
**Approved**: 2026-11-13 - user: "Aprovo as tarefas"
**Build**: `pnpm exec tsc --noEmit; pnpm run build; pnpm exec oxfmt --check backend/server/api.ts`
**Run identifiers**: `node --import tsx --test --test-reporter=tap backend/tests/patient-identifier.test.mjs`
**Run api**: `node --import tsx --test --test-reporter=tap backend/tests/patient-edit.test.mjs`
**Run client**: `node --import tsx --test --test-reporter=tap frontend/tests/api.test.mjs`
**Run regression**: `node --test --test-reporter=tap backend/tests/auth-schema.test.mjs`
**Run admissions**: `node --import tsx --test --test-reporter=tap backend/tests/admission-api.test.mjs`

## Test Coverage Matrix

> Generated from `docs/AGENTS.md`, `package.json`, `backend/tests/admission-api.test.mjs`, `backend/tests/auth-schema.test.mjs`, and `frontend/tests/api.test.mjs`. No separate repository test runner is configured. Existing `oxfmt` checks fail on several unrelated baseline files; check changed files separately rather than formatting unrelated files.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Identifier validation | unit | CPF and CNS valid and invalid check digits, all official CNS prefixes, accepted formats and invalid characters | `backend/tests/patient-identifier.test.mjs` | `Run identifiers` |
| Patient update API | integration | Auth, valid update, invalid identifiers and bounds, equivalent duplicates, self-match, not found and database failure | `backend/tests/patient-edit.test.mjs` | `Run api` |
| Client requests | unit | Request payload and failed response preserve the API error | `frontend/tests/api.test.mjs` | `Run client` |
| Patient screen | e2e browser walk | Inline editing, cancel, save, filters, multiple admissions, invalid input, duplicate, error and pending state | `frontend/src/components/Pacientes.tsx` | Browser walk against local fixture API |
| API guide | none | Document editing behavior and its scope and concurrency limits | `docs/api-pacientes.md` | Build plus document review |

## Gate Check Commands

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | Unit changes | Run the applicable `Run identifiers` or `Run client` command and build. |
| Full | API or screen changes | Run `Run identifiers`, `Run api`, `Run client`, `Run regression` and build; perform the relevant browser walk for screen changes. |
| Build | Documentation | Build and inspect the API guide. |

All tests belong to the task that adds their behavior. The browser walk uses isolated fixtures; no real patient data is created, modified, or deleted for testing.

## Execution Plan

### Phase 1: Validated updates

```
T1 → T2 → T3 → T4 → T5
```

## Task Breakdown

### T1: Validate patient identifiers

**What**: Implement and test CPF/CNS normalization and check-digit validation against the approved rules.
**Where**: `backend/server/patient-identifier.ts`
**Depends on**: None
**Reuses**: Official CNS validation rules cited by the spec
**Requirement**: PATEDIT-07, PATEDIT-08, PATEDIT-13

**Done when**:

- [x] Valid and invalid CPF and CNS examples, including official CNS prefixes, are distinguished.
- [x] Accepted punctuation and spaces normalize to digits; unrelated characters are rejected.
- [x] `Run identifiers` passes at least 4 named tests; build passes.

**Tests**: unit
**Gate**: quick
**Commit**: `feat(api): validate patient identifiers`

### T2: Validate patient updates and formatted duplicates

**What**: Enforce the approved identifier validation and equivalent-duplicate detection for patient updates.
**Where**: `backend/server/api.ts`
**Depends on**: T1
**Reuses**: Existing `PATCH /api/patients/:id`, authorization, validation and 409 error contracts
**Requirement**: PATEDIT-06, PATEDIT-07, PATEDIT-08, PATEDIT-09, PATEDIT-10, PATEDIT-13, PATEDIT-14

**Done when**:

- [x] A valid update saves digits only; malformed identifiers and existing formatted duplicates do not update a patient.
- [x] An identifier equivalent to the same patient's existing identifier can be saved.
- [x] Tests exercise valid, invalid, duplicate, own-identifier, missing-patient, failure and unauthorized requests with isolated fake Prisma.
- [x] `Run api` passes at least 6 named tests and the full gate passes.
- [x] No changes are made to unrelated create routes, schema or migrations; concurrent writes are not claimed to be protected.

**Tests**: integration
**Gate**: full
**Commit**: `feat(api): guard patient identifier updates`

### T3: Extend the patient update client

**What**: Allow the client to send the three supported patient fields and preserve API errors.
**Where**: `frontend/src/lib/api.ts`
**Depends on**: T2
**Reuses**: Existing `updatePatient`, `PatientInput` and `ApiError`
**Requirement**: PATEDIT-03, PATEDIT-11

**Done when**:

- [x] The update client sends name, CPF/CNS and municipality in the PATCH body and returns the persisted response.
- [x] The existing name-only update call remains compatible.
- [x] Client tests verify the request payload and API error details; `Run client` and build pass.

**Tests**: unit
**Gate**: quick
**Commit**: `feat(frontend): support patient data updates`

### T4: Edit patient data inline

**What**: Extend the existing patient editor to the three patient fields, preserve drafts on errors, and refresh filtered admissions.
**Where**: `frontend/src/components/Pacientes.tsx`
**Depends on**: T3
**Reuses**: Existing inline edit, save and cancel actions, admission pagination and error display
**Requirement**: PATEDIT-01, PATEDIT-02, PATEDIT-03, PATEDIT-04, PATEDIT-05, PATEDIT-06, PATEDIT-07, PATEDIT-08, PATEDIT-09, PATEDIT-10, PATEDIT-11, PATEDIT-12

**Done when**:

- [x] Inline edit initializes all three fields, cancel restores saved values, and pending saves cannot be repeated.
- [x] Successful saves update all visible rows for the patient and reload the current filtered list from the API.
- [x] Invalid inputs and API failures show an error and retain the draft without presenting it as persisted.
- [x] Browser walk exercises each control, multiple admissions, active search, invalid identifiers, duplicate conflict and a failed save with isolated fixtures.
- [x] Full gate and build pass.

**Tests**: e2e browser walk
**Gate**: full
**Commit**: `feat(frontend): edit patient details inline`

### T5: Document patient update limits

**What**: Document validation, normalized output and the editing-only duplicate protection and concurrency limitations.
**Where**: `docs/api-pacientes.md`
**Depends on**: T4
**Reuses**: Existing API reference
**Requirement**: PATEDIT-07, PATEDIT-08, PATEDIT-10, PATEDIT-13

**Done when**:

- [x] The API guide accurately describes the revised patient update behavior and its limits.
- [x] Document review and build pass without changing other guides or migrations.

**Tests**: none - documentation-only
**Gate**: build
**Commit**: `docs(api): explain patient update validation`

## Checks

**C1** - Edit initializes all three patient fields (PATEDIT-01, AC 1).
Proof: walk - activate edit and compare inputs with the API fixture.

**C2** - Cancel discards the draft (PATEDIT-02, AC 2).
Proof: walk - change all three fields, cancel and inspect persisted display.

**C3** - Save sends all three fields to PATCH (PATEDIT-03, AC 3).
Proof: run client | `ok 6 - sends all patient fields in an update`

**C4** - Save updates all visible admissions for the patient (PATEDIT-04, AC 4).
Proof: walk - save a patient shown in two admissions and inspect both rows.

**C5** - Save refreshes the active filtered paginated list (PATEDIT-05, AC 5).
Proof: walk - inspect filtered results after a name change and verify the reload request retains page 2 and active filters.

**C6** - Blank and overlong names or municipalities are rejected (PATEDIT-06, AC 6).
Proof: walk - enter blank and overlong names and municipalities; verify errors and unchanged fixture.

**C7** - Invalid CPF check digits are rejected (PATEDIT-07, AC 7).
Proof: walk - enter an invalid CPF; verify the error, retained draft and unchanged fixture.

**C8** - Invalid CNS numbers are rejected (PATEDIT-08, AC 8).
Proof: walk - enter an invalid CNS; verify the error, retained draft and unchanged fixture.

**C9** - A previously invalid identifier must be corrected to save the edit (PATEDIT-09, AC 9).
Proof: walk - edit an existing invalid identifier, attempt to save without correction, then correct it.

**C10** - A formatted duplicate is rejected with HTTP 409 (PATEDIT-10, AC 10).
Proof: run api | `ok 3 - rejects formatting-equivalent identifiers owned by another patient`

**C11** - Failed saves retain the draft and show the API error (PATEDIT-11, AC 11).
Proof: walk - reject an update and inspect the draft, error and persisted row.

**C12** - A pending save cannot be repeated (PATEDIT-12, AC 12).
Proof: walk - hold the update request open and inspect the disabled save action.

**C13** - Formatted identifiers are stored as digits (PATEDIT-13, AC 13).
Proof: run api | `ok 2 - saves formatted identifiers as digits`

**C14** - Patient updates still require the API credential (PATEDIT-14, AC 14).
Proof: run api | `ok 4 - rejects unauthenticated patient updates`

**C15** - Existing API authentication regression remains green (PATEDIT-14, AC 14).
Proof: run regression | `ok 5 - existing API retains guard and protected clinical routes`

**C16** - API rejects invalid bounds (PATEDIT-06, AC 6).
Proof: run api | `ok 1 - rejects invalid patient field bounds`

**C17** - API rejects invalid CPF and CNS (PATEDIT-07, PATEDIT-08, AC 7, AC 8).
Proof: run api | `ok 5 - rejects invalid CPF and CNS during updates`

**C18** - Partial updates require a valid existing identifier (PATEDIT-09, AC 9).
Proof: run api | `ok 9 - requires correction of an invalid stored identifier on partial update`

**C19** - Space-formatted CNS is persisted as digits (PATEDIT-13, AC 13).
Proof: run api | `ok 11 - stores a space-formatted CNS as digits`

**C20** - Space-formatted duplicate CNS returns a conflict message (PATEDIT-10, AC 10).
Proof: run api | `ok 12 - rejects space-formatted CNS duplicates with an explanatory message`

**C21** - CPF check digits are validated (PATEDIT-07, AC 7).
Proof: run identifiers | `ok 1 - validates CPF check digits`

**C22** - CNS validation covers official prefixes (PATEDIT-08, AC 8).
Proof: run identifiers | `ok 2 - validates definitive and provisional CNS`

**C23** - Admission API combines filters with pagination (PATEDIT-05, AC 5).
Proof: run admissions | `ok 1 - filters admission list by date, clinic, search, and pagination`

## Handoff

**Settled mid-build:** none.
**Dispatched:** independent Verifier at HEAD `43a62a3`, returned FAIL with five findings.
**Walked:** P1 - in isolated browser fixtures, opened Pacientes, edited three fields, canceled, rejected invalid and duplicate identifiers and server errors while retaining the draft, disabled a pending save, saved and reloaded two admissions, and verified the active search became empty after a name change. An invalid existing identifier was corrected before save. In a separate fixture, blank and overlong names and municipalities displayed errors, as did simulated API errors for an invalid CPF and CNS; each draft remained and fixture values were unchanged. With search `Paciente`, clinic 1, date range 2025-01-01 to 2025-12-31 and page 2, saved a valid name and observed the refreshed fixture row and request containing all filters and page 2. These browser fixtures mock the API; they do not prove live database persistence or filtering. No real patient record was modified.

## Phase Execution Map

```
Phase 1: T1 → T2 → T3 → T4 → T5
```
