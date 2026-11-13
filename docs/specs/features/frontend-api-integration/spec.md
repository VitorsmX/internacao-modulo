# Frontend/API Integration Specification

**Approved**: 2026-11-13 - user: "Aprovo a especificação; pode seguir para o Design"

## Problem Statement

The interface currently displays sample records and keeps edits only in React
state, while the API already reads and writes clinical records in PostgreSQL.
Connect the main data screens to that API so users see and manage persisted
admissions without exposing the API's shared development credential in browser
code.

## Goals

- [ ] Load real admission and clinic data in Painel, Pacientes, and Cadastro.
- [ ] Persist supported patient and admission operations through the API.
- [ ] Keep unsupported fields and sample metrics from appearing as persisted data.
- [ ] Keep the Bearer credential out of browser requests' source code and built assets.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Host-system login, production authentication, or HTTPS deployment | The selected credential proxy is for local development only. |
| Access to real API data from a remote Figma preview | The user selected localhost-only access for the authenticated development proxy. |
| Schema changes, Prisma migrations, or database changes | The user selected fields supported by the current schema/API. |
| Persistence for Opções, municipalities, or CIDs | No corresponding data models or API routes exist; Opções remains local. |
| Persisting gender, applicant, evaluation date, means, provider, CID, or AIH cost | These fields are absent from the current schema and were deferred. |
| Deleting admissions | The API has no admission-delete route or approved retention policy. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Development API credential | Vite's local development proxy adds the Bearer server-side; the browser calls same-origin `/api` and never receives the secret. | The API currently requires a server-side shared token, and the user selected local-proxy authentication. | y - user selected `local-proxy` |
| Development server exposure | Bind the authenticated Vite development server to `127.0.0.1`; do not expose the credential proxy to remote preview clients. | Exposing the proxy on `0.0.0.0` would let reachable clients call the protected API. | y - user selected `localhost-only` |
| Data contract | Use only the current patient, clinic, and admission schema/API fields; do not generate or apply migrations. | The user selected `current-schema`. | y - user selected `current-schema` |
| Connected screen scope | Connect Painel, Pacientes, and Cadastro; leave Opções local and mark it non-persistent. | The user selected `data-screens`. | y - user selected `data-screens` |
| Pacientes row semantics | Show one row per admission with related patient and clinic; a patient with multiple admissions appears in multiple rows. | The user selected `admission-rows`. | y - user selected `admission-rows` |
| Duplicate CPF/CNS during registration | Show the existing patient and require confirmation before creating the admission; preserve existing name and municipality. | The user selected `confirm-reuse`. | y - user selected `confirm-reuse` |
| New patient plus admission save | Treat both writes as atomic; a failed admission must not leave a newly-created patient. | The user selected `atomic`. | y - user selected `atomic` |
| Unsupported dashboard metrics | Replace sample values with counts derived from persisted admissions; omit costs, mortality, provider, and other unavailable measures. | These values cannot be computed from the selected schema. | y - implied by `current-schema`; no data source exists |

**Open questions:** none - all scope and behavior decisions are resolved above.

## User Stories

### P1: View persisted admissions ⭐ MVP

**User Story**: As an application user, I want the main screens to show admissions and clinics from PostgreSQL so that the interface reflects the system's actual records.

**Why P1**: Showing persisted records is the primary purpose of connecting the frontend to the API.

**Acceptance Criteria**:

1. WHEN Painel, Pacientes, or Cadastro loads THEN the system SHALL request data through same-origin `/api` routes and SHALL NOT use sample patient or dashboard records as a success-shaped fallback.
2. WHEN the Pacientes screen receives admission results THEN the system SHALL show one row per admission with the admission status and dates, related patient name/CPF-CNS/municipality, and clinic name.
3. WHEN an authenticated user filters or searches admissions by date range, clinic, or patient name/CPF-CNS THEN the system SHALL show only matching persisted admissions and preserve API pagination.
4. WHEN Painel receives admission data THEN the system SHALL show total, active, and discharged admission counts grouped by clinic, with its date-range and clinic filters applied to those counts.
5. IF the API returns no records THEN the system SHALL show an explicit empty state and zero counts rather than sample values.
6. IF the API is unavailable or rejects the request, including HTTP 401 THEN the system SHALL show an actionable error state and SHALL NOT display sample records as database results.
7. WHEN a user exports the Pacientes table THEN the system SHALL export all admissions matching the active filters, using only persisted schema-supported fields.
8. WHEN a user exports the Painel summary THEN the system SHALL export the persisted counts matching the active date and clinic filters.
9. IF no admissions match the active Pacientes filters THEN the system SHALL show an empty state and retain the selected filters.

**Independent Test**: With a mocked API returning known admissions, render each screen and verify the row values, counts, filters, empty state, and error state; no result is sourced from `initialPatients` or hard-coded dashboard metrics.

### P1: Register and update supported records ⭐ MVP

**User Story**: As an application user, I want to register admissions and update patient names through the API so that successful changes remain in PostgreSQL after reload.

**Why P1**: A display-only connection would leave the existing registration and edit actions misleading.

**Acceptance Criteria**:

1. WHEN an authenticated user opens Cadastro THEN the system SHALL offer only schema-supported patient and admission fields and SHALL populate clinic choices from the clinics API.
2. WHEN an authenticated user submits a new patient and a valid admission THEN the system SHALL create both records atomically and return the persisted admission with its related patient and clinic.
3. IF a submitted CPF/CNS already exists THEN the system SHALL show the existing patient's name and municipality and require explicit confirmation before creating an admission for that patient.
4. WHEN an authenticated user confirms reuse of an existing patient THEN the system SHALL create the admission linked to that patient without changing the saved patient name or municipality.
5. IF new-patient admission creation fails THEN the system SHALL leave neither the new patient nor the admission persisted.
6. WHEN an authenticated user saves a patient-name edit THEN the system SHALL update the patient through the API and refresh the displayed admission data from the persisted response.
7. The Pacientes screen SHALL NOT offer admission deletion or imply that deleting a patient with admissions is supported.
8. IF a create or update request fails THEN the system SHALL show the API error and SHALL NOT show an unsaved change as persisted.
9. IF the clinic list is empty or unavailable THEN the system SHALL disable admission submission and explain that no clinic is available.
10. WHILE the existing-patient confirmation is displayed, the system SHALL preserve the entered admission fields.
11. IF the user declines existing-patient reuse THEN the system SHALL NOT create an admission.

**Independent Test**: With a mocked API, create a new patient/admission, exercise duplicate confirmation, simulate a failed atomic create, and update a patient's name; verify request bodies and resulting UI state.

### P2: Keep development authentication server-side

**User Story**: As a developer running the local application, I want the Vite proxy to authenticate API requests without exposing the shared token to browser code.

**Why P2**: The current API is protected by a shared Bearer token, which must not be embedded in a frontend bundle.

**Acceptance Criteria**:

1. WHEN the browser sends a same-origin `/api` request through the Vite development server THEN the system SHALL attach `Authorization: Bearer <API_BEARER_TOKEN>` only in the server-side proxy request.
2. The browser source and production build SHALL NOT read `API_BEARER_TOKEN` or contain its configured value.
3. IF the development token is missing THEN the system SHALL NOT forward an unauthenticated request as an authenticated success, and the screen SHALL show the resulting API error.
4. WHILE the authenticated development proxy is enabled, the Vite server SHALL listen only on `127.0.0.1`.
5. The Opções screen SHALL identify municipality and CID lists as local and non-persistent.

**Independent Test**: Run the frontend build with a unique dummy token in the environment and verify that the token is absent from emitted assets; inspect a mocked proxy request to verify the server-side header.

## Edge Cases

- IF a clinic list is empty or unavailable THEN Cadastro SHALL prevent submission and show why a clinic cannot be selected.
- IF the API returns a duplicate-patient response THEN Cadastro SHALL preserve entered admission fields while showing the existing patient confirmation.
- IF a user declines duplicate-patient reuse THEN the system SHALL not create an admission.
- IF an admission page has no results after filtering THEN Pacientes SHALL show its empty state while retaining the selected filters.
- IF Opções is changed THEN the interface SHALL identify those lists as local and non-persistent.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| FEAPI-01 | P1: View persisted admissions | Tasks | Implemented (T3, T5, T8) |
| FEAPI-02 | P1: View persisted admissions | Tasks | Implemented (T5) |
| FEAPI-03 | P1: View persisted admissions | Tasks | Implemented (T1, T5) |
| FEAPI-04 | P1: View persisted admissions | Tasks | Implemented (T1, T6) |
| FEAPI-05 | P1: View persisted admissions | Tasks | Implemented (T5, T6) |
| FEAPI-06 | P1: View persisted admissions | Tasks | Implemented (T3, T6) |
| FEAPI-07 | P1: View persisted admissions | Tasks | Implemented (T3, T5) |
| FEAPI-08 | P1: View persisted admissions | Tasks | Implemented (T6) |
| FEAPI-09 | P1: View persisted admissions | Tasks | Implemented (T5) |
| FEAPI-10 | P1: Register and update supported records | Tasks | Implemented (T7) |
| FEAPI-11 | P1: Register and update supported records | Tasks | Implemented (T2, T7) |
| FEAPI-12 | P1: Register and update supported records | Tasks | Implemented (T2, T7) |
| FEAPI-13 | P1: Register and update supported records | Tasks | Implemented (T2, T7) |
| FEAPI-14 | P1: Register and update supported records | Tasks | Implemented (T2, T7) |
| FEAPI-15 | P1: Register and update supported records | Tasks | Implemented (T3, T5) |
| FEAPI-16 | P1: Register and update supported records | Tasks | Implemented (T5) |
| FEAPI-17 | P1: Register and update supported records | Tasks | Implemented (T3, T7) |
| FEAPI-18 | P1: Register and update supported records | Tasks | Implemented (T7) |
| FEAPI-19 | P1: Register and update supported records | Tasks | Implemented (T7) |
| FEAPI-20 | P1: Register and update supported records | Tasks | Implemented (T7) |
| FEAPI-21 | P2: Keep development authentication server-side | Tasks | Implemented (T4) |
| FEAPI-22 | P2: Keep development authentication server-side | Tasks | Implemented (T4) |
| FEAPI-23 | P2: Keep development authentication server-side | Tasks | Implemented (T4) |
| FEAPI-24 | P2: Keep development authentication server-side | Tasks | Implemented (T4) |
| FEAPI-25 | P2: Keep development authentication server-side | Tasks | Implemented (T8) |

**Coverage**: 25 total, 25 mapped to tasks, 0 unmapped; Design and Tasks approved.

## Task Approval

**Approved**: 2026-11-13 - user: "Aprovar"

## Differences from the source

Not applicable; no visual capture or external design source was provided.

## Sources

- User request: “ok, o objjetivo é conectar o frontend com a API e fazer a comunicação com os dados do banco de dados para aparecer na tela e no sistema. poderia verificar os endpoints?”
- User decision: `authentication=local-proxy`, `data_scope=current-schema`, `ui_scope=data-screens`.
- User decisions: `table_rows=admission-rows`, `duplicate_patient=confirm-reuse`, `partial_failure=atomic`.
- `backend/server/api.ts` - current API routes, authorization, validation, and response fields.
- `backend/prisma/schema.prisma` - persisted patient, clinic, and admission fields and relations.
- `frontend/src/App.tsx` and `frontend/src/components/` - current screens, sample data, and local-only actions.
- `docs/api-pacientes.md` and `docs/sistema.md` - documented API contract and security limits.

## Success Criteria

- [ ] Painel and Pacientes show only API-backed records and counts.
- [ ] Cadastro creates an admission linked to a new or explicitly reused patient, with no partial new-patient write on failure.
- [ ] Patient-name edits persist through the API.
- [ ] Both CSV exports contain current API-backed records and filters.
- [ ] The configured Bearer token is absent from frontend source requests and browser build assets.
- [ ] The frontend and API guides document the local-only proxy and unsupported data fields.
