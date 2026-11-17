# Admission Edit Context

**Gathered:** 2026-11-17
**Spec:** `docs/specs/features/admission-edit/spec.md`
**Status:** Decisions recorded

## Feature Boundary

Connect the existing admission update API to the Pacientes screen and allow an
existing admission's discharge information to be recorded or corrected.

## Implementation Decisions

- Editable fields: clinic, admission date, status, discharge date and discharge
  type. User: `campos=todos`.
- A mistaken discharge can be reverted to Internado. When saved, discharge date
  and discharge type are cleared. User: `reversao=permitir-limpar`.
- Use an action separate from patient-data editing. User:
  `interface=acao-separada`.

## Specific References

The existing patient edit action and admission registration screen establish
the application conventions. No design capture was supplied.

## Deferred Ideas

None.
