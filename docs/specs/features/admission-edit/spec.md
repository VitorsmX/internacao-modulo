# Admission Edit Specification

**Approved**: 2026-11-17 - user: "Aprovo a especificação"

## Problem Statement

The Pacientes screen displays admission and discharge information but cannot
edit it. The API already exposes an admission update route, so users need a
screen action to register or correct the discharge of an existing admission.

## Goals

- Edit one selected admission and persist the changes through the existing API.
- Record, correct or reverse a discharge while preserving patient-data editing.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Editing patient identity through the admission action | The existing separate action already handles patient details. |
| Reassigning an admission to another patient | Not part of the selected editable fields. |
| Database schema changes and migrations | Existing admission fields and route are sufficient. |
| Conflict detection between simultaneous edits | The existing route does not provide versioning; last successful write may win. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Editable fields | Clinic, admission date, status, discharge date and type | User selected all fields | Yes - user: `campos=todos` |
| Reversal of discharge | Allow Internado and clear date and type on save | User selected reversal | Yes - user: `reversao=permitir-limpar` |
| Interaction | Separate admission editing action | User selected separate action | Yes - user: `interface=acao-separada` |
| Admission rules | Alta requires a valid discharge date not earlier than admission; Internado has no discharge date | Existing API contract | Yes - repository |
| Discharge type | Optional text, at most 100 characters | Existing API contract | Yes - repository |
| Authentication | Reuse existing API request and authentication mechanism | Existing application contract | Yes - repository |
| Simultaneous updates | No new conflict detection | Existing route has no version guard | Yes - repository |
| Remaining dimensions | No new retry, rate limit, lifecycle or logging behavior | Existing infrastructure remains unchanged | Yes - repository |

**Open questions:** none.

## User Stories

### P1: Edit an admission and its discharge

**User Story**: As a user, I want to edit an existing admission so that its
clinic, dates and discharge status reflect the actual record.

**Why P1**: Discharges currently cannot be updated through the screen.

**Acceptance Criteria**:

1. WHEN a user chooses the admission-edit action on a row THEN the system SHALL open an editor initialized with that admission's clinic, admission date, status, discharge date and discharge type.
2. WHEN the user cancels admission editing THEN the system SHALL discard the draft without updating the admission.
3. WHEN the user saves a valid admission edit THEN the system SHALL send the selected admission ID and the five editable fields to `PATCH /api/admissions/:id`.
4. WHEN a saved admission has status Alta THEN the system SHALL persist the selected discharge date and optional discharge type.
5. WHEN a user changes status from Alta to Internado and saves THEN the system SHALL persist null discharge date and null discharge type.
6. IF a clinic or admission date is missing THEN the system SHALL display a validation error and SHALL NOT send the update.
7. IF status is Alta and the discharge date is missing or precedes the admission date THEN the system SHALL display a validation error and SHALL NOT send the update.
8. IF discharge type exceeds 100 characters THEN the system SHALL display a validation error and SHALL NOT send the update.
9. IF an admission update fails THEN the system SHALL display the error and retain the draft without presenting it as saved.
10. WHILE an admission update is pending the system SHALL prevent a second save for that draft.
11. WHEN an admission update succeeds THEN the system SHALL display the returned admission values and refresh the currently filtered and paginated admissions list.
12. WHEN a user edits one admission THEN the system SHALL leave other admissions and patient identity unchanged.
13. The system SHALL preserve the existing separate patient-data editing action.
14. The system SHALL preserve the existing authentication requirement for admission updates.

**Independent Test**: Using isolated API fixtures, edit an existing admission,
register and correct discharge dates, reverse discharge, cancel and exercise
validation and failure states; verify the request and refreshed list.

## Edge Cases

- A patient can have multiple admissions; updates address the admission ID,
  not every admission belonging to that patient.
- If an edited admission no longer matches an active filter, the refreshed
  server-filtered list determines whether it remains visible.
- A failed refresh must remain visible as an error rather than being presented
  as a successful refresh.
- Simultaneous writes are not protected against lost updates.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| ADMEDIT-01 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-02 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-03 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-04 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-05 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-06 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-07 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-08 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-09 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-10 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-11 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-12 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-13 | P1: Edit an admission and its discharge | Specify | Pending |
| ADMEDIT-14 | P1: Edit an admission and its discharge | Specify | Pending |

**Coverage:** 14 total, tasks not yet defined.

## Differences from the source

Not applicable; no design capture was supplied.

## Sources

- User request and decisions in `context.md`.
- `backend/server/api.ts` - existing PATCH route, validation and authentication.
- `frontend/src/components/Pacientes.tsx` - existing list and patient editor.
- `frontend/src/components/Cadastro.tsx` - admission fields and current controls.
- `frontend/src/lib/api.ts` - existing API client.

## Success Criteria

- [ ] An admission can be edited and the resulting list refreshed.
- [ ] An existing discharge date can be corrected or cleared by reversing status.
- [ ] Invalid and failed edits do not appear as saved.
