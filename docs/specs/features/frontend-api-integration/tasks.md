# Frontend/API Integration Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, the walk, `check_proofs`, and the Verifier).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/frontend-api-integration/design.md`
**Status**: Approved
**Approved**: 2026-11-13 - user: "Aprovar"
**Build**: `pnpm exec tsc --noEmit; pnpm run build; pnpm exec oxfmt --check backend/server/api.ts`
**Run api**: `node --import tsx --test --test-reporter=tap backend/tests/admission-api.test.mjs`
**Run client**: `node --import tsx --test --test-reporter=tap frontend/tests/api.test.mjs`
**Run proxy**: `node --import tsx --test --test-reporter=tap frontend/tests/vite-proxy.test.mjs`
**Run auth**: `node --test --test-reporter=tap backend/tests/auth-schema.test.mjs`
**Run api-live**: `node --test --test-reporter=tap backend/tests/api-read.test.mjs`
**Run readme**: `node -e 'const fs=require("node:fs"); const d=fs.readFileSync("README.md","utf8"); for(const token of ["127.0.0.1","/api","API_BEARER_TOKEN"]) if(!d.includes(token)) throw new Error("Missing "+token); console.log("ok 1 - README documents the local API workflow")'`
**Run api-docs**: `node -e 'const fs=require("node:fs"); const d=fs.readFileSync("docs\\\\api-pacientes.md","utf8"); for(const token of ["/api/admissions/summary","/api/admissions/register","PATIENT_EXISTS","cpf_cns"]) if(!d.includes(token)) throw new Error("Missing "+token); console.log("ok 1 - API guide documents admission integration contracts")'`
**Run system-docs**: `node -e 'const fs=require("node:fs"); const d=fs.readFileSync("docs\\\\sistema.md","utf8").toLocaleLowerCase("pt-BR"); for(const token of ["127.0.0.1","api_bearer_token","opções","não persistente"]) if(!d.includes(token)) throw new Error("Missing "+token); console.log("ok 1 - system guide documents local data and proxy boundaries")'`

---

## Test Coverage Matrix

> Generated from `docs/AGENTS.md`, `README.md`, `docs/sistema.md`, `package.json`, and the three existing tests. No project test config or CI test workflow exists. Existing tests use Node's built-in `node:test`; the API-read suite requires the local API and PostgreSQL. The repository-wide `oxfmt --check` baseline currently fails on 25 pre-existing files, so the pre-change Build gate checks only the existing, cleanly formatted API entrypoint. Newly created files must be formatted and checked in their own task.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Admission query and summary routes | integration | Every new query path, pagination, valid/invalid date ranges, clinic filters, zero counts, and aggregation by status through Fastify injection with fake Prisma | `backend/tests/admission-api.test.mjs` | `Run api` |
| Admission registration routes | integration | New-patient success, duplicate conflict without writes, confirmed-existing-patient success, invalid input, and transaction rollback on failure | `backend/tests/admission-api.test.mjs` | `Run api` |
| Frontend API client | unit | Every client operation, query/body serialization, non-2xx errors, all-page CSV retrieval, and supported-field export | `frontend/tests/api.test.mjs` | `Run client` |
| Vite development proxy | integration | Server-side header injection, missing token, loopback binding, no client define, and configured-token absence from a production build | `frontend/tests/vite-proxy.test.mjs` | `Run proxy` |
| React screens | e2e browser walk | All three stories plus loading, empty, error/401, filter, duplicate confirmation/decline, save/edit, CSV, and local-only Options behavior | `frontend/src/components/*.tsx` | TLC Walk in the integrated browser at `http://127.0.0.1:8443`, using API fixtures and the local API where available |
| Existing deterministic regression tests | unit/integration | Preserve existing schema, generated-client, workspace-layout, and build-path assertions | `backend/tests/auth-schema.test.mjs`, `backend/tests/workspace-layout.test.mjs` | `Run regression` |
| Existing database-backed API regression | integration | Preserve read authentication, pagination, detail relationships, status filtering, empty search, and read-only database behavior | `backend/tests/api-read.test.mjs` | `Run api-live` |
| README quick start | none | Document local-only proxy setup and development commands | `README.md` | `Run readme` |
| API reference | none | Document actual route contracts, supported fields, and duplicate behavior | `docs/api-pacientes.md` | `Run api-docs` |
| System guide | none | Document connected screens, local Options data, and proxy limits | `docs/sistema.md` | `Run system-docs` |

## Gate Check Commands

> Generated from the project scripts, existing tests, and configured formatter.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | After an API or frontend-client task | `Run api`; `Run client`; `Run proxy`, as applicable to the task |
| Full | After a screen task or final integration | `Run api`; `Run client`; `Run proxy`; `Run auth`; `node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs`; `Run api-live`; perform the specified TLC browser walk |
| Build | After each task that changes application code, and at phase completion | `pnpm exec tsc --noEmit; pnpm run build; pnpm exec oxfmt --check backend/server/api.ts`; format and check each newly created source/test file in its own task |
| Docs | After documentation-only changes | Run the applicable `Run readme`, `Run api-docs`, or `Run system-docs` command and review its guide |

**Co-located tests:** API route tests stay in `backend/tests/admission-api.test.mjs`; frontend client and proxy tests stay under `frontend/tests/`. Each API/client/proxy task adds its own assertions in the same task as the production change. Screen criteria are additionally verified in the integrated-browser walk because the repository has no React or Playwright test runner.

---

## Execution Plan

Phases run sequentially. Tasks within each phase run in order.

### Phase 1: API and access foundation

```
T1 → T2 → T3
T4
```

### Phase 2: Connected screens

The API/client foundation must be complete before connecting each screen.

```
T1 → T5 → T8
T3 → T5
T4 → T5
T1 → T6 → T8
T3 → T6
T4 → T6
T2 → T7 → T8
T3 → T7
T4 → T7
T5 → T8
T6 → T8
T7 → T8
```

### Phase 3: Documentation

Update the guides only after the connected workflow is complete.

```
T8 → T9 → T10 → T11
```

---

## Task Breakdown

### T1: Add server-side admission filters and summary

**What**: Add validated admission date filters and the per-clinic status summary to the existing testable Fastify API.
**Where**: `backend/server/api.ts`
**Depends on**: None
**Reuses**: `admissionSelect`, existing `GET /api/admissions`, date parsing, Prisma delegates
**Requirement**: FEAPI-03, FEAPI-04

**Done when**:

- [x] `GET /api/admissions` applies date range, clinic, search, and pagination filters from the server.
- [x] `GET /api/admissions/summary` returns total, Internado, and Alta counts for every clinic, including zero-count clinics.
- [x] Invalid or reversed dates return HTTP 400 without querying records.
- [x] Fastify-injected tests use fake Prisma and cover filters, pagination, status grouping, and empty results.
- [x] `Run api` passes with at least 4 named tests; the build gate passes.

**Tests**: integration
**Gate**: quick

**Commit**: `feat(api): add admission filters and summary`

### T2: Add atomic patient-admission registration

**What**: Add the registration route that returns a duplicate-patient confirmation or atomically creates a new patient and admission.
**Where**: `backend/server/api.ts`
**Depends on**: T1
**Reuses**: Prisma `$transaction`, the existing admission validation and select shape
**Requirement**: FEAPI-11, FEAPI-12, FEAPI-13, FEAPI-14

**Done when**:

- [ ] New patient and admission are created in one Prisma transaction.
- [ ] Existing CPF/CNS returns HTTP 409 with the matching patient fields and performs no write.
- [ ] A confirmed existing-patient request creates only an admission and preserves the patient profile.
- [ ] Invalid related IDs and transaction failures return explicit errors; rollback leaves no new patient.
- [ ] `Run api` passes with at least 8 named tests; the build gate passes.

**Tests**: integration
**Gate**: quick

**Commit**: `feat(api): register admissions atomically`

### T3: Create the typed frontend API client

**What**: Add the typed same-origin API client and tested request/response helpers for admissions, clinics, registration, updates, errors, and CSV pagination.
**Where**: `frontend/src/lib/api.ts`
**Depends on**: T2
**Reuses**: Existing Fastify JSON response and error contracts
**Requirement**: FEAPI-01, FEAPI-06, FEAPI-07, FEAPI-15, FEAPI-17

**Done when**:

- [ ] Client requests use relative `/api` URLs and never add a browser-side Bearer header.
- [ ] Types match the patient, clinic, admission, summary, pagination, and duplicate-conflict responses.
- [ ] Non-2xx responses retain HTTP status and API message for UI errors.
- [ ] CSV export helpers retrieve every page for active filters and use only schema-supported fields.
- [ ] `Run client` passes with at least 5 named tests; the build gate passes.

**Tests**: unit
**Gate**: quick

**Commit**: `feat(frontend): add typed clinical API client`

### T4: Secure the local Vite API proxy

**What**: Load the local development token server-side, attach it only to `/api` proxy requests, and bind authenticated Vite mode to loopback.
**Where**: `frontend/vite.config.ts`
**Depends on**: None
**Reuses**: Existing `/api` proxy target and Vite proxy configuration
**Requirement**: FEAPI-21, FEAPI-22, FEAPI-23, FEAPI-24

**Done when**:

- [ ] The proxy forwards the configured credential only in the server-side request.
- [ ] Authenticated proxy mode binds Vite to `127.0.0.1`; missing token never produces an authenticated success.
- [ ] A build with a unique dummy token confirms that the value is absent from emitted assets and client defines.
- [ ] `Run proxy` passes with at least 5 named tests; the build gate passes.

**Tests**: integration
**Gate**: quick

**Commit**: `fix(frontend): keep API proxy credentials local`

### T5: Connect the admissions table

**What**: Replace local patient rows with paginated API-backed admissions, filters, supported patient-name editing, and filtered CSV export.
**Where**: `frontend/src/components/Pacientes.tsx`
**Depends on**: T1, T3, T4
**Reuses**: Existing table, search/date/clinic controls, badges, and App navigation
**Requirement**: FEAPI-01, FEAPI-02, FEAPI-03, FEAPI-05, FEAPI-07, FEAPI-09, FEAPI-15, FEAPI-16

**Done when**:

- [ ] The screen shows one row per admission with persisted patient, clinic, date, and status values.
- [ ] Search, date, clinic, and pagination changes fetch matching API pages; an empty page retains the selected filters.
- [ ] Patient-name edits persist through `PATCH /api/patients/:id`; no admission-delete action is offered.
- [ ] CSV export includes all filtered admissions and only supported persisted fields.
- [ ] Browser walk covers populated, empty, error, filter, edit, export, and no-delete states; the build gate passes.

**Tests**: e2e browser walk
**Gate**: full

**Commit**: `feat(frontend): show persisted admissions`

### T6: Connect dashboard summaries

**What**: Replace hard-coded dashboard metrics and export with the API summary and its date/clinic filters.
**Where**: `frontend/src/components/Dashboard.tsx`
**Depends on**: T1, T3, T4
**Reuses**: Existing filter controls, card/table primitives, and CSV action
**Requirement**: FEAPI-04, FEAPI-05, FEAPI-06, FEAPI-08

**Done when**:

- [ ] Total, Internado, and Alta counts are derived from the summary API and grouped by persisted clinic names.
- [ ] Date and clinic filters refresh the server summary; no provider, cost, mortality, or sample metrics remain.
- [ ] Dashboard CSV contains the currently filtered summary.
- [ ] Browser walk covers known counts, zero counts, API failure, filters, and CSV; the build gate passes.

**Tests**: e2e browser walk
**Gate**: full

**Commit**: `feat(frontend): show database-backed dashboard`

### T7: Connect admission registration

**What**: Replace the demo form with supported patient/admission fields, API clinic choices, duplicate confirmation, and persisted success/error states.
**Where**: `frontend/src/components/Cadastro.tsx`
**Depends on**: T2, T3, T4
**Reuses**: Existing form controls, App navigation, and API error/success contracts
**Requirement**: FEAPI-10, FEAPI-11, FEAPI-12, FEAPI-13, FEAPI-14, FEAPI-17, FEAPI-18, FEAPI-19, FEAPI-20

**Done when**:

- [ ] The form exposes only persisted fields and loads clinic choices from the API.
- [ ] New patient and admission submission uses the atomic route; existing CPF/CNS requires confirmation and preserves saved name/municipality.
- [ ] Confirmation creates an admission linked to the existing patient; declining creates no record.
- [ ] Empty/unavailable clinics disable submission; failed writes preserve entered values and show errors.
- [ ] Browser walk covers new patient, duplicate confirmation, confirmation/decline, no clinics, and failed save; the build gate passes.

**Tests**: e2e browser walk
**Gate**: full

**Commit**: `feat(frontend): persist admission registration`

### T8: Remove demo state and label local Options

**What**: Remove sample patient state and obsolete screen props from the application shell, and identify municipality/CID lists as local and non-persistent.
**Where**: `frontend/src/App.tsx`
**Depends on**: T5, T6, T7
**Reuses**: Existing navigation and Options view
**Requirement**: FEAPI-01, FEAPI-25

**Done when**:

- [ ] App no longer imports or supplies `initialPatients` as screen data.
- [ ] Connected screens render without demo patient state or local save/delete callbacks.
- [ ] Opções visibly identifies municipality and CID lists as local and non-persistent.
- [ ] Browser walk verifies no demo fallback and the Options notice; the build gate passes.

**Tests**: e2e browser walk
**Gate**: full

**Commit**: `fix(frontend): remove demo state from connected screens`

### T9: Update the quick start

**What**: Update the root quick start for the connected frontend, local-only API proxy, and test/build commands.
**Where**: `README.md`
**Depends on**: T8
**Reuses**: Existing quick start and environment instructions
**Requirement**: FEAPI-21, FEAPI-22, FEAPI-24

**Done when**:

- [ ] README explains the API-backed screens and local development startup.
- [ ] README states that authenticated proxy mode is loopback-only and is not production authentication.
- [ ] `Run readme` passes and the build gate passes.

**Tests**: none - documentation-only
**Gate**: docs

**Commit**: `docs(readme): document local API workflow`

### T10: Update the API reference

**What**: Document admission filters, summary and registration routes, duplicate confirmation, supported persisted fields, and API error behavior.
**Where**: `docs/api-pacientes.md`
**Depends on**: T9
**Reuses**: Existing API route and response reference
**Requirement**: FEAPI-03, FEAPI-04, FEAPI-10, FEAPI-11, FEAPI-12, FEAPI-13, FEAPI-14

**Done when**:

- [ ] API reference matches implemented route paths, request/response fields, and status codes.
- [ ] Unsupported demo-only fields are identified as not persisted.
- [ ] `Run api-docs` passes and the build gate passes.

**Tests**: none - documentation-only
**Gate**: docs

**Commit**: `docs(api): document admission integration routes`

### T11: Update the system guide

**What**: Update the system guide for the connected screens, local-only Options data, and development authentication boundaries.
**Where**: `docs/sistema.md`
**Depends on**: T10
**Reuses**: Existing system and security guidance
**Requirement**: FEAPI-21, FEAPI-22, FEAPI-24, FEAPI-25

**Done when**:

- [ ] System guide identifies Opções municipality/CID lists as local and non-persistent.
- [ ] System guide states that the Vite proxy token remains server-side and loopback-only.
- [ ] `Run system-docs` passes and the build gate passes.

**Tests**: none - documentation-only
**Gate**: docs

**Commit**: `docs(system): clarify local data and proxy security`

---

## Checks

**C1** - Each connected screen requests same-origin API data and never falls back to sample data (FEAPI-01, AC 1).
Proof: walk - open Painel, Pacientes, and Cadastro with API fixtures and verify `/api` requests and no sample records.

**C2** - Pacientes shows one row per admission with persisted patient and clinic fields (FEAPI-02, AC 2).
Proof: walk - fixture two admissions for one patient and verify two rows with their related fields.

**C3** - Admission date, clinic, search, and pagination filters produce matching API results (FEAPI-03, AC 3).
Proof: run api | `ok 1 - filters admission list by date, clinic, search, and pagination`

**C4** - Dashboard reports correct total, Internado, and Alta counts by clinic for active filters (FEAPI-04, AC 4).
Proof: run api | `ok 2 - aggregates Internado and Alta counts by clinic`

**C5** - Empty API results show zero counts and an empty state without samples (FEAPI-05, AC 5).
Proof: walk - return empty pages and summary from API fixtures and verify empty states and zeros.

**C6** - API failure and HTTP 401 show actionable errors without sample data (FEAPI-06, AC 6).
Proof: run client | `ok 2 - parses API errors without hiding HTTP status`

**C7** - Pacientes CSV exports every filtered admission and supported fields (FEAPI-07, AC 7).
Proof: run client | `ok 3 - loads all pages for a filtered patient CSV`

**C8** - Dashboard CSV exports the persisted summary under the active filters (FEAPI-08, AC 8).
Proof: walk - change date and clinic filters, export, and verify CSV values match the displayed summary fixture.

**C9** - Empty filtered results retain their selected filters (FEAPI-09, AC 9).
Proof: walk - apply filters with no matches and verify the empty state and filter values remain.

**C10** - Cadastro exposes only supported fields and API-provided clinic choices (FEAPI-10, AC 1).
Proof: walk - open Cadastro with clinic fixtures and verify unsupported fields are absent.

**C11** - New patient and admission persist atomically and return the related admission (FEAPI-11, AC 2).
Proof: run api | `ok 4 - creates a new patient and admission atomically`

**C12** - Duplicate CPF/CNS displays the matching patient and awaits explicit confirmation (FEAPI-12, AC 3).
Proof: walk - submit a duplicate CPF/CNS and verify the confirmation identifies the existing patient.

**C13** - Confirmed reuse creates an admission without changing saved patient data (FEAPI-13, AC 4).
Proof: run api | `ok 6 - creates an admission for a confirmed existing patient`

**C14** - Failed admission creation rolls back the new patient (FEAPI-14, AC 5).
Proof: run api | `ok 7 - rolls back a newly created patient when admission creation fails`

**C15** - Patient-name edits use the API and refresh persisted admission rows (FEAPI-15, AC 6).
Proof: run client | `ok 5 - sends patient updates and confirmed patient IDs through API`

**C16** - Pacientes offers no admission-delete action (FEAPI-16, AC 7).
Proof: walk - inspect row actions and verify no delete control is present.

**C17** - Failed create/update operations preserve unsaved form/table values and show errors (FEAPI-17, AC 8).
Proof: walk - reject a create and update request and verify prior persisted values remain visible with an error.

**C18** - Missing or unavailable clinics disable Cadastro submission with an explanation (FEAPI-18, AC 9).
Proof: walk - return an empty clinic collection and verify submit is disabled and the reason is visible.

**C19** - Duplicate confirmation preserves entered admission fields while awaiting a decision (FEAPI-19, AC 10).
Proof: walk - trigger duplicate confirmation and verify clinic, dates, status, and discharge details remain.

**C20** - Declining duplicate reuse sends no admission creation request (FEAPI-20, AC 11).
Proof: walk - decline reuse and verify no POST to either admission registration route occurs.

**C21** - Vite adds the API credential only to the server-side proxy request (FEAPI-21, AC 1).
Proof: run proxy | `ok 1 - adds the server-side token only to proxied API requests`

**C22** - The configured token is absent from client definitions and production assets (FEAPI-22, AC 2).
Proof: run proxy | `ok 4 - builds production assets without the configured marker`

**C23** - Missing development credentials do not authenticate requests and surface an API error (FEAPI-23, AC 3).
Proof: run proxy | `ok 5 - leaves API requests unauthenticated when the token is missing`

**C24** - Authenticated proxy mode listens only on `127.0.0.1` (FEAPI-24, AC 4).
Proof: run proxy | `ok 2 - uses loopback host when credential proxy is enabled`

**C25** - Opções identifies municipality and CID lists as local and non-persistent (FEAPI-25, P2 AC 5).
Proof: walk - open Opções and verify the non-persistence notice is visible.

**C26** - Existing database-backed collection routes continue returning paginated persisted data (FEAPI-01, P1 AC 1).
Proof: run api-live | `ok 2 - returns paginated results for all three collections`

**C27** - Existing API authorization remains enabled for protected clinical routes (FEAPI-21, P2 AC 1).
Proof: run auth | `ok 5 - existing API retains guard and protected clinical routes`

**C28** - The quick start documents the local API workflow and loopback-only credential configuration (FEAPI-21, P2 AC 4).
Proof: run readme | `ok 1 - README documents the local API workflow`

**C29** - The API guide documents summary/registration routes and supported fields (FEAPI-11, P1 AC 2).
Proof: run api-docs | `ok 1 - API guide documents admission integration contracts`

**C30** - The system guide identifies Options as non-persistent and explains the proxy boundary (FEAPI-25, P2 AC 5).
Proof: run system-docs | `ok 1 - system guide documents local data and proxy boundaries`

---

## Handoff

**Settled mid-build**: local-proxy; current-schema; data-screens; admission-rows; confirm-reuse; atomic; localhost-only; server-queries.
**Dispatched**: Batch 1 (Phases 1-2, T1-T8) authorized worker, at HEAD `82c04a92f5d4917b76ab3bdebb05157b4b1d7f8e`; in progress. Batch 2 (Phase 3, T9-T11) held until Batch 1 returns; not dispatched.
**Walked**: none.

## Phase Execution Map

```
Phase 1 → Phase 2 → Phase 3

Phase 1:  T1 → T2 → T3
          T4

Phase 2:  T1 → T5 → T8
          T3 → T5
          T4 → T5
          T1 → T6 → T8
          T3 → T6
          T4 → T6
          T2 → T7 → T8
          T3 → T7
          T4 → T7
          T5 → T8
          T6 → T8
          T7 → T8

Phase 3:  T8 → T9 → T10 → T11
          T8 → T9 → T10 → T11
```
