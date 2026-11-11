# Authentication Schema for Cookie Sessions

**Approved**: 2026-11-11 - user: "Aprovar especificação"

## Problem Statement

The Prisma schema currently contains only clinical records. The next authentication phase will use HTTP cookies, so the schema needs users and persisted sessions before that implementation begins.

## Goals

- [x] Define role, user, and persisted-session schema structures for later cookie authentication.
- [x] Validate the schema and generate Prisma types without applying a database migration.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Replacing Bearer authentication or implementing cookies | The user requested schema structures only. |
| Generating or applying a database migration | The user selected schema-only changes. |
| Editing application guides or other project documentation | The user requested no documentation updates for now. |
| Login, logout, password hashing, authorization, or session lifecycle code | These belong to the later HTTP/cookie migration. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Authentication persistence | Add `Usuarios` and database-backed `Sessoes` models for opaque cookie sessions. | The user selected persisted database sessions. | y - user selected `db_sessions` |
| User identity and account fields | Unique e-mail, `senha_hash`, `ativo`, and created/updated timestamps. | The user selected `email_password`; the account fields were included in the approved proposal. | y - user selected `email_password` and approved the scope |
| User roles | `PerfilUsuario` contains `ADMIN` and `OPERADOR`; new users default to `OPERADOR`. | The user selected `admin_operator` and approved the proposed default. | y - user approved the scope |
| Session record | Store a unique token hash, user relation, creation, expiration, and optional revocation timestamps; cascade session deletion with user deletion. | The user approved the proposed session model; expiration and revocation support future server-side session control. | y - user approved the scope |
| Database changes | Update only the Prisma schema and generate the client; do not create or apply a migration. | The user selected `schema_only`. | y - user selected `schema_only` |
| Documentation | Do not edit system guides; create only TLC feature artifacts required by the approved workflow. | The user selected `allow` for only those artifacts. | y - user selected `allow` |

**Open questions:** none - all decisions for this schema-only change were approved.

---

## User Stories

### P1: Preparing the schema for cookie sessions ⭐ MVP

**User Story**: As a developer, I want user roles and persisted session models in Prisma so that the later HTTP-cookie migration can build on a validated schema.

**Why P1**: These database structures are the requested prerequisite for the upcoming authentication migration.

**Acceptance Criteria**:

1. The Prisma schema SHALL define `PerfilUsuario` with exactly `ADMIN` and `OPERADOR`.
2. The Prisma schema SHALL define `Usuarios` with an auto-increment integer primary key, unique e-mail, password-hash field, `PerfilUsuario` defaulting to `OPERADOR`, active flag defaulting to true, and created/updated timestamps.
3. The Prisma schema SHALL define `Sessoes` with an auto-increment integer primary key, unique token-hash field, required user foreign key, creation and expiration timestamps, nullable revocation timestamp, a user relation that cascades deletion, and indexes on user and expiration.
4. WHEN Prisma validates and generates the client from the backend schema THEN the system SHALL expose generated `Usuarios`, `Sessoes`, and `PerfilUsuario` types without requiring a migration to be applied.
5. The API SHALL retain its existing Bearer authorization guard and protected patient, clinic, and admission routes.

**Independent Test**: Run Prisma validation and client generation, confirm the generated models and enum, and inspect the server diff to ensure authentication code remains unchanged.

## Edge Cases

- IF a session is revoked THEN the schema SHALL permit `revogada_em` to remain null or contain a timestamp.
- IF a user is deleted THEN the related session rows SHALL be deleted through the declared cascade relation.
- IF a session's expiry needs querying THEN the schema SHALL provide an index on `expira_em`.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| AUTHSC-01 | P1: Preparing the schema for cookie sessions | Execute | Verified |
| AUTHSC-02 | P1: Preparing the schema for cookie sessions | Execute | Verified |
| AUTHSC-03 | P1: Preparing the schema for cookie sessions | Execute | Verified |
| AUTHSC-04 | P1: Preparing the schema for cookie sessions | Execute | Verified |
| AUTHSC-05 | P1: Preparing the schema for cookie sessions | Execute | Verified |

**Coverage**: 5 total, 5 mapped to execution checks, 0 unmapped.

## Differences from the source

Not applicable; no UI or external reference source was provided.

## Sources

- User request: “irei fazer a migração para http e cookies, poderia adicionar enums e modelos para o schema, não precisa alterar a documentação por enquanto”
- User-approved scope: persisted database sessions; e-mail and password-hash user fields; `ADMIN` and `OPERADOR` roles; schema-only, no migration; no general documentation edits.
- `backend/prisma/schema.prisma` - existing model and field conventions.
- `backend/prisma.config.ts` and `package.json` - Prisma validation and generation commands.

## Checks

**Build**: `pnpm exec prisma validate --config backend/prisma.config.ts && pnpm db:generate`

**Run schema**: `pnpm exec prisma validate --config backend/prisma.config.ts && pnpm db:generate && node --test --test-reporter=tap backend/tests/auth-schema.test.mjs`

**Run api-auth**: `node --test --test-name-pattern=rejects --test-reporter=tap backend/tests/api-read.test.mjs`

**C1** - The schema defines the exact requested role enum and account defaults and fields.
Proof: run schema | `ok 1 - authentication schema defines the role enum and user fields`

**C2** - The schema defines persisted sessions, token-hash uniqueness, expiry/revocation fields, cascade deletion, and indexes.
Proof: run schema | `ok 2 - authentication schema defines persisted sessions and lifecycle fields`

**C3** - Prisma accepts the schema and generates the requested models and enum without a database migration.
Proof: run schema | `ok 3 - Prisma client exposes authentication models and role enum`

**C4** - The existing API retains Bearer authentication and routes; this schema change does not edit its implementation.
Proof: run schema | `ok 4 - existing API keeps Bearer authentication and protected read routes`

Proof: run api-auth | `ok 1 - rejects missing and invalid`
Proof: walk | `401 UNAUTHORIZED for requests without or with an invalid token on all protected read routes`

**Success Criteria**:

- [x] Prisma validation and client generation succeed with the new authentication schema.
- [x] The four focused schema tests pass without applying migrations or changing API behavior.

**Implementation evidence**: `pnpm exec prisma validate --config backend/prisma.config.ts`, `pnpm db:generate`, `node --test --test-reporter=tap backend/tests/auth-schema.test.mjs` (4/4), and `pnpm exec tsc --noEmit` passed. The existing migrations directory still contains only its pre-existing `20261109153946_init` migration.

## Handoff

**Walked:** Started the local API with its configured environment. `GET /health` returned HTTP 200. Requests without a token and with an invalid token returned HTTP 401 `UNAUTHORIZED` for patient, clinic, and admission collection/detail routes. Stopped the temporary API process. This schema-only feature has no browser screen.
