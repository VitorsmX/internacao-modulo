# Authentication Schema for Cookie Sessions Context

**Gathered:** 2026-11-11
**Spec:** `docs/specs/features/auth-cookie-schema/spec.md`
**Status:** Implemented and locally verified

## Feature Boundary

Add Prisma enum and models needed for a future HTTP-cookie authentication migration. This change does not implement authentication or apply a database migration.

## Implementation Decisions

### Persisted sessions

- The user selected database-backed sessions (`db_sessions`).
- Store an opaque session token hash, not the raw cookie token.
- Include creation, expiry, and nullable revocation timestamps.
- Cascade session deletion when its user is deleted.

### User identity and roles

- The user selected e-mail and password-hash identity fields (`email_password`).
- Add the `ADMIN` and `OPERADOR` role values (`admin_operator`).
- Default new users to `OPERADOR`.
- Name account fields `email`, `senha_hash`, `perfil`, `ativo`, `criado_em`, and `atualizado_em`.
- Name session fields `usuario_id`, `token_hash`, `criada_em`, `expira_em`, and `revogada_em`.

### Scope

- The user selected `schema_only`; do not create or apply a migration.
- The user selected `allow` for only the TLC feature artifacts. Do not edit system guides.
- Keep current Bearer API behavior unchanged.

### Agent's Discretion

- Follow existing Prisma naming and relation conventions.
- Use `VarChar(254)` for e-mail, `VarChar(255)` for password hashes, and `Char(64)` for a 64-character token digest.
- Store session timestamps as PostgreSQL `Timestamptz(6)`.
- Add unique constraints, indexes, and cascade behavior to support the approved schema.

### Declined / Undiscussed Gray Areas → Assumptions

- None. Decisions affecting this schema scope were presented and confirmed.

## Specific References

- Existing conventions in `backend/prisma/schema.prisma`.
- User response: `authenticationModel=db_sessions, userFields=email_password, roles=admin_operator, migration=schema_only`.

## Deferred Ideas

- Implementing cookie handling, login/logout, password hashing and verification, session issuance/revocation, and authorization in the planned HTTP migration.
