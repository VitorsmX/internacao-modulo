# Delegating User Identity to the Host System

**Status**: Approved; supersedes the earlier local user/session schema scope.
**Previous approval (superseded)**: 2026-11-11 - user: "Aprovar especificação"
**Approved**: 2026-11-13 - user: "Aprovo a especificação; pode executar"

## Problem Statement

This application will run as a module of a host system that already manages user registration. It must not own a duplicate user or session schema. The current API Bearer guard remains unchanged; integration with the host system is deferred.

## Goals

- Remove the local `PerfilUsuario`, `Usuarios`, and `Sessoes` Prisma definitions and generated client artifacts.
- Document that user registration and identity are owned by the host system.
- Preserve the current API Bearer guard and clinical data models.
- Validate and regenerate Prisma client without creating or applying a database migration.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Dropping physical database tables or changing database contents | The user selected schema/code-only changes without database changes. |
| Integrating host-system authentication or changing the Bearer guard | The user chose to keep current Bearer behavior; integration is a separate step. |
| Login, logout, cookies, or local user/session management | The host system already owns registration and this module will not duplicate it. |
| Updating documents outside `docs/sistema.md` and this feature's TLC artifacts | The user selected these documentation locations. |

## Decisions

| Decision | Selection |
| --- | --- |
| Database scope | Schema and generated client only; do not alter the database or create/apply a migration. |
| Documentation | Update `docs/sistema.md` and `docs/specs/features/auth-cookie-schema/`. |
| API authentication | Keep the current Bearer guard and document that host authentication integration is not implemented here. |

## Assumptions & Open Questions

| Assumption | Default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| The host-system authentication contract will be integrated later. | Keep current Bearer behavior in this change. | The user asked to keep Bearer while host integration is deferred. | y - user selected `keep_bearer` |
| Physical database tables are not part of this removal. | Do not connect to or alter a database. | The user selected `schema_only`. | y - user selected `schema_only` |

**Open questions:** none for the approved scope.

## User Stories

### P1: Delegating user identity to the host system ⭐ MVP

**User Story**: As the maintainer of a module within a larger system, I want this module to avoid owning duplicate user and session models so the host system remains the source of user identity.

**Why P1**: The host system already provides user registration.

## Acceptance Criteria

1. The Prisma schema SHALL NOT define `PerfilUsuario`, `Usuarios`, or `Sessoes`.
2. WHEN the Prisma client is generated from the schema THEN its public client and generated model metadata SHALL NOT expose `PerfilUsuario`, `Usuarios`, or `Sessoes`.
3. WHEN Prisma validates the schema and generates the client THEN existing clinical models SHALL remain available, without creating or applying a database migration.
4. The system documentation SHALL state that registration and user identity are managed by the host system, that this module has no local user/session tables, and that host authentication integration is deferred.
5. The API SHALL retain its existing Bearer authentication guard and protected patient, clinic, and admission routes.

## Requirement Traceability

| Requirement ID | Acceptance Criterion | Status |
| --- | --- | --- |
| HOSTAUTH-01 | No local auth enum or models in Prisma schema | Verified |
| HOSTAUTH-02 | Generated Prisma client exposes no local auth models or enum | Verified |
| HOSTAUTH-03 | Prisma validates and generates while clinical models remain; no migration | Verified |
| HOSTAUTH-04 | System docs assign registration and identity to host system and defer integration | Verified |
| HOSTAUTH-05 | Existing Bearer guard and clinical routes remain | Verified |

**Coverage**: 5 total, 5 mapped to checks, 0 unmapped.

## Sources

- User request: “excluir as tabelas de usuario e sessões e faça as devidas modificações nos documentos, pois esse sistema será um módulo para outro sistema com cadastro já existente”
- User decisions: `scope=schema_only`; documentation in `docs/sistema.md` and `docs/specs/features/auth-cookie-schema/`; `apiAuth=keep_bearer`.
- `backend/prisma/schema.prisma`, `backend/tests/auth-schema.test.mjs`, and `backend/generated/prisma/` - local schema, tests, and generated client.
- `docs/sistema.md` - system architecture and authentication documentation.

## Checks

**Build**: `pnpm exec prisma validate --config backend/prisma.config.ts && pnpm db:generate`

**Run schema**: `pnpm exec prisma validate --config backend/prisma.config.ts && pnpm db:generate && node --test --test-reporter=tap backend/tests/auth-schema.test.mjs`

**Run api-auth**: `node --test --test-name-pattern=rejects --test-reporter=tap backend/tests/api-read.test.mjs`

**C1** - The schema has no local auth enum or models and preserves clinical models.
Proof: run schema | `ok 1 - schema omits local authentication models and retains clinical models`

**C2** - The generated client omits local auth model and enum exports and metadata.
Proof: run schema | `ok 2 - generated Prisma client omits local authentication exports`

**C3** - Prisma validation and generation pass, and the client retains clinical model exports without migration.
Proof: run schema | `ok 3 - generated Prisma client retains clinical model exports`

**C4** - Documentation delegates user identity to the host system and defers integration.
Proof: run schema | `ok 4 - documentation delegates user identity to the host system`

**C5** - The API retains its current Bearer guard and protected clinical routes.
Proof: run schema | `ok 5 - existing API retains guard and protected clinical routes`
Proof: run api-auth | `ok 1 - rejects missing and invalid`

## Handoff

No browser walk applies; this feature changes schema and documentation only.
**Dispatched:** Independent Verifier pending; dispatch after proof run at the committed HEAD.
