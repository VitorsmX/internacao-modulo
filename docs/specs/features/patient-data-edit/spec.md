# Patient Data Edit Specification

**Approved**: 2026-11-13 - user: "Aprovo a especificação"

## Problem Statement

The Pacientes screen edits patient names but does not allow users to correct CPF/CNS or municipality. The current API accepts free-form identifiers and compares duplicate identifiers as exact text, so additional validation is required for safe editing.

## Goals

- Enable inline editing and persisted updates of patient name, CPF/CNS, and municipality.
- Validate identifiers and identify existing duplicates despite formatting differences during edits.
- Preserve existing admission list, filters, authentication, and error behavior.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Age, patient deletion, admission editing | Not requested for this change. |
| Schema changes and migrations | Existing patient fields suffice; no migration is authorized in this phase. |
| Validation or duplicate detection for other write flows | The user limited the new duplicate protection to editing. |
| Global uniqueness during simultaneous or external writes | Requires broader database protection and is explicitly not guaranteed by this feature. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Edit interaction | Inline, in the admissions table | Existing editing pattern | Yes - user: `edicao=inline` |
| Identifier validation | Valid CPF or CNS with check digits | Avoid saving invalid identifiers | Yes - user: `validacao=rigorosa` |
| Existing invalid identifier | Correct before saving | Avoid preserving invalid identifiers in a saved edit | Yes - user: `antigos=corrigir` |
| Formatted duplicates | Compare identifiers ignoring punctuation | Equivalent identifiers represent the same number | Yes - user: `duplicados=equivalentes` |
| Protection scope | Editing only; other or concurrent writes are not protected | User chose limited scope | Yes - user: `unicidade=edicao` |
| Existing persisted fields | Name, CPF/CNS, municipality | Existing schema and API | Yes - repository |
| Name and municipality bounds | Required nonblank strings, maximum 200 and 120 characters | Existing API contract | Yes - repository |
| Display and identifier format | Accept digits and conventional CPF punctuation or CNS spaces; save digits only after an edit | Compare equivalent formats consistently without a migration | Yes - user: `formato=digitos` |
| Authorization | Reuse existing authenticated `/api` route and development proxy | Existing architecture | Yes - repository |

**Open questions:** none - resolved or recorded above.

## User Stories

### P1: Correct patient data in the admissions list

**User Story**: As a user, I want to edit a patient's stored name, CPF/CNS and municipality so that their displayed and persisted records are correct.

**Why P1**: The existing screen edits only the name.

**Acceptance Criteria**:

1. WHEN a user chooses the existing edit action on an admission THEN the system SHALL provide inline inputs initialized with the patient's current name, CPF/CNS, and municipality.
2. WHEN the user cancels an edit THEN the system SHALL discard the draft and display the previously persisted patient values.
3. WHEN the user saves a valid edit THEN the system SHALL send the three patient fields to `PATCH /api/patients/:id`.
4. WHEN a valid edit succeeds THEN the system SHALL display the returned patient values in every visible admission belonging to that patient.
5. WHEN a valid edit succeeds THEN the system SHALL refresh the filtered, paginated admission list from the API.
6. IF a name or municipality is blank or exceeds its API maximum THEN the system SHALL display a validation error and SHALL NOT save the edit.
7. IF a CPF does not contain 11 digits with valid check digits THEN the system SHALL display a validation error and SHALL NOT save the edit.
8. IF a CNS does not contain 15 digits satisfying the official CNS validation rules THEN the system SHALL display a validation error and SHALL NOT save the edit.
9. IF an existing patient's identifier is invalid THEN the system SHALL require a valid replacement before saving any field.
10. IF the edited identifier matches another patient's CPF/CNS after removing accepted punctuation and spaces THEN the system SHALL reject the edit with HTTP 409 and a duplicate message.
11. IF the update request fails THEN the system SHALL display the error, retain the editable draft, and SHALL NOT show the unsaved values as persisted.
12. WHILE a save request is pending the system SHALL prevent a second save for the same draft.
13. WHEN the user saves an identifier with accepted punctuation THEN the system SHALL persist the identifier as digits only.
14. The system SHALL preserve the existing server-side authentication requirement for patient updates.

**Independent Test**: With API fixtures, edit and save all three fields, reload the page, verify multiple admissions, cancel an edit, reject invalid identifiers and formatted duplicates, and simulate an API error.

## Edge Cases

- Duplicate comparisons ignore accepted CPF punctuation and CNS spaces, but preserve the current patient as a valid match for its own identifier.
- If an edit makes a record no longer match the active search, the refreshed list SHALL reflect the server-filtered result.
- When the list or API is unavailable, the existing explicit error states remain.
- Other write paths and simultaneous requests can still create formatting-equivalent duplicates; this limitation is documented and not presented as global uniqueness.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| PATEDIT-01 | P1: Correct patient data | Specify | Pending |
| PATEDIT-02 | P1: Correct patient data | Specify | Pending |
| PATEDIT-03 | P1: Correct patient data | Specify | Pending |
| PATEDIT-04 | P1: Correct patient data | Specify | Pending |
| PATEDIT-05 | P1: Correct patient data | Specify | Pending |
| PATEDIT-06 | P1: Correct patient data | Specify | Pending |
| PATEDIT-07 | P1: Correct patient data | Execute | Implementing |
| PATEDIT-08 | P1: Correct patient data | Execute | Implementing |
| PATEDIT-09 | P1: Correct patient data | Specify | Pending |
| PATEDIT-10 | P1: Correct patient data | Specify | Pending |
| PATEDIT-11 | P1: Correct patient data | Specify | Pending |
| PATEDIT-12 | P1: Correct patient data | Specify | Pending |
| PATEDIT-13 | P1: Correct patient data | Execute | Implementing |
| PATEDIT-14 | P1: Correct patient data | Specify | Pending |

**Coverage**: 14 total, 14 mapped to tasks, 0 unmapped; task approval pending.

## Differences from the source

Not applicable; no design capture was supplied.

## Sources

- User request and decisions recorded in `context.md`.
- `backend/prisma/schema.prisma`, `backend/server/api.ts` - persisted fields and existing API.
- `frontend/src/components/Pacientes.tsx`, `frontend/src/lib/api.ts` - current editing flow.
- [Official CNS validation rules](https://integracao.esusaps.bridge.ufsc.tech/v742/ledi/documentacao/regras/algoritmo_CNS.html) - definitive and provisional CNS checks.

## Success Criteria

- [ ] A valid patient edit persists all three fields and appears on refreshed admissions.
- [ ] Invalid and duplicate identifiers do not produce a successful edit.
- [ ] Failed edits retain the user's draft and show an explicit error.
- [ ] Scope and concurrency limits are documented.
