# Host-System User Identity Context

**Gathered:** 2026-11-13
**Spec:** `docs/specs/features/auth-cookie-schema/spec.md`
**Status:** Revised spec approved for execution.

**Approved**: 2026-11-13 - user: "Aprovo a especificação; pode executar"

## Feature Boundary

Remove local user/session model definitions from the Prisma schema and generated client. Document that this module relies on a host system's existing user registration. Do not alter database contents or apply migrations.

## Implementation Decisions

### User identity ownership

- The user selected schema/code-only changes without database changes: `scope=schema_only`.
- Registration and identity are managed by the host system, not duplicated in this module.

### API authentication

- The user selected: “Manter o Bearer atual e documentar que a integração externa fica para outra etapa (recomendado)”.
- Keep the API's existing Bearer guard. Host authentication integration is not included in this change.

### Documentation scope

- The user selected `docs/sistema.md` and `docs/specs/features/auth-cookie-schema/`.
- Do not update other guides in this change.

## Deferred Ideas

- Integrating the host system's authentication contract with this API.
- Any database migration or physical table removal.
