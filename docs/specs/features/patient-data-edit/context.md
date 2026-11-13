# Patient Data Edit Context

**Gathered:** 2026-11-13
**Spec:** `.specs/features/patient-data-edit/spec.md`
**Status:** Specification approved

## Feature Boundary

Expand patient editing to name, CPF/CNS, and municipality in the existing admissions table. Update the API client, validate input, display errors, refresh the affected patient rows, and test the behavior. Age, patient deletion, admission edits, schema changes, and migrations are outside this feature.

## Implementation Decisions

### Editing interaction

- User: `edicao=inline` - edit the patient fields directly in the table.
- A patient may have multiple admissions; their patient data is shared.

### CPF/CNS validation

- User: `validacao=rigorosa` - require a valid CPF or CNS, including check digits, for the applicable identifier.
- User: `antigos=corrigir` - existing invalid identifiers must be corrected before any edit can be saved.
- User: `duplicados=equivalentes` - treat the same identifier with different punctuation as a duplicate.
- User: `unicidade=edicao` - check equivalent identifiers during editing only; other API writes and simultaneous requests are not protected by this feature.
- User: `formato=digitos` - persist only digits after an edit.

## Specific References

- User request: “Então faça os quatro passos para poder alterar os dados de um paciente”.
- Existing patient edit flow in `frontend/src/components/Pacientes.tsx`.

## Deferred Ideas

- Age, patient deletion, and editing admission-specific fields.
