# Testes de leitura e autenticação da API Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: activate it by name and follow its Execute flow and Critical Rules. Do not search for skill files by filesystem path. The skill is the source of truth for the full flow.

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: skipped - execução direta, sem decisão arquitetural
**Status**: Done
**Approved**: 2026-11-11 - user: "approve"
**Build**: `pnpm run build`
**Run api-read-tests**: `node --test --test-reporter=tap tests/api-read.test.mjs`

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md` and `docs/api-pacientes.md`; no project tests or test-runner configuration exist. The approved spec selects Node's built-in `node:test` runner.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| API HTTP routes | integration | Every scoped GET route: authentication, paginated list, detail, status filter, empty search result, and read-only/redacted test diagnostics | `tests/api-read.test.mjs` | `node --test --test-reporter=tap tests/api-read.test.mjs` |
| API test documentation | none | Build gate only; documentation states local preconditions and command | `docs/api-pacientes.md` | build gate only |

## Gate Check Commands

> Generated from the project scripts and the approved test command.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Unit tests only | Not applicable; this feature has integration tests. |
| Full | API integration tests | `node --test --test-reporter=tap tests/api-read.test.mjs` |
| Build | Documentation task or phase completion | `pnpm run build` |

## Execution Plan

### Phase 1: API smoke tests and usage

```
T1 → T2
```

## Task Breakdown

### T1: Add read-only API smoke tests

**What**: Create an HTTP integration suite for authenticated GET routes covering every acceptance criterion.
**Where**: `tests/api-read.test.mjs`
**Depends on**: None
**Reuses**: The local API contract in `server/api.ts` and the Node built-in `node:test` runner.
**Requirement**: APIREAD-01, APIREAD-02, APIREAD-03, APIREAD-04, APIREAD-05, APIREAD-06, APIREAD-07

**Done when**:

- [x] Tests cover missing and invalid Bearer credentials for all six protected read routes.
- [x] Tests verify the paginated response shape for patients, clinics, and admissions.
- [x] Tests query details by IDs returned from lists and verify admissions include patient and clinic relations.
- [x] Tests verify the `Internado` filter and an empty patient search result.
- [x] Requests use only GET; failure messages do not print response payloads or credentials.
- [x] `node --test --test-reporter=tap tests/api-read.test.mjs` passes against the local API and database.

**Tests**: integration
**Gate**: full
**Commit**: unavailable - workspace has no Git repository.

### T2: Document the smoke test procedure

**What**: Document how to run the read-only API smoke tests against the local API.
**Where**: `docs/api-pacientes.md`
**Depends on**: T1
**Reuses**: Existing local API startup and environment instructions.
**Requirement**: APIREAD-07

**Done when**:

- [x] Documentation names the local API prerequisite and the test command.
- [x] Documentation does not print, expose, or request committing the Bearer token.
- [x] `pnpm run build` passes.

**Tests**: none
**Gate**: build
**Commit**: unavailable - workspace has no Git repository.

## Checks

**Build**: `pnpm run build`
**Run api-read-tests**: `node --test tests/api-read.test.mjs`

**C1** - Every protected collection and detail GET returns HTTP 401 with `error=UNAUTHORIZED` when Bearer is absent or invalid (APIREAD-01, AC 1)  
Proof: run api-read-tests | `ok 1 - rejects missing and invalid Bearer for every read route`

**C2** - All three collection GETs return a valid one-item page and consistent pagination metadata (APIREAD-02, AC 2)  
Proof: run api-read-tests | `ok 2 - returns paginated results for all three collections`

**C3** - Patient and clinic detail GETs return HTTP 200 and the listed ID (APIREAD-03, AC 3)  
Proof: run api-read-tests | `ok 3 - returns patient and clinic details by listed IDs`

**C4** - Admission detail GET returns HTTP 200 with patient and clinic relations (APIREAD-04, AC 4)  
Proof: run api-read-tests | `ok 4 - returns admission details with related records`

**C5** - Every item from the `status=Internado` filter has status `Internado` (APIREAD-05, AC 5)  
Proof: run api-read-tests | `ok 5 - filters admissions by status`

**C6** - A unique unmatched patient search returns an empty page with zero totals (APIREAD-06, AC 6)  
Proof: run api-read-tests | `ok 6 - returns empty pagination for a search with no matches`

**C7** - The test helper sends only GET requests and diagnostics omit response bodies and credentials (APIREAD-07, AC 7)  
Proof: run api-read-tests | `ok 7 - keeps requests read-only and diagnostics redacted`

## Handoff

**Settled mid-build**: none
**Dispatched**: none
**Walked**: not applicable; this feature has no screen.
**Verification limitation**: The workspace has no Git repository, so commits and HEAD-based TLC proofs are unavailable.

## Phase Execution Map

```
Phase 1: T1 → T2
```
