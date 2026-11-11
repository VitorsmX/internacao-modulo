# Organização do frontend em `frontend/` Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/frontend-directory-layout/design.md`
**Status**: Complete
**Approved**: 2026-11-11 - user: "Aprovar tarefas"
**Build**: `pnpm run build && pnpm exec tsc --noEmit`

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `README.md`, `docs/sistema.md`, `docs/api-pacientes.md`, and `package.json`. One existing integration test file uses Node's built-in `node:test`; no lint script is configured. `pnpm format` rewrites files, so it is not a non-mutating gate.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| ---------- | ------------------ | -------------------- | ---------------- | ----------- |
| Frontend workspace / Vite configuration | integration | Root dev command serves the frontend shell and module; build output and public assets are in the specified location; Figma deploy paths match | `backend/tests/workspace-layout.test.mjs` | `node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs` |
| Prisma configuration | integration | Root Prisma command uses the backend config and generates the client under `backend/generated/prisma/` | `backend/tests/workspace-layout.test.mjs` | `pnpm db:generate && node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs` |
| Documentation and TLC paths | integration | Project guides and specs are physically under `docs/`; root README and agent/TLC bridges resolve to the documented content | `backend/tests/workspace-layout.test.mjs` | `node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs` |
| Existing API behavior | integration | Preserve all existing read-only API assertions; no data mutation | `backend/tests/api-read.test.mjs` | `node --test --test-reporter=tap backend/tests/api-read.test.mjs` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| ---------- | ----------- | ------- |
| Quick | Frontend workspace or path changes with isolated integration assertions | `node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs` |
| Full | After integrating frontend, backend, and documentation paths | `pnpm run build && pnpm exec tsc --noEmit && pnpm db:generate && node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs && node --test --test-reporter=tap backend/tests/api-read.test.mjs` |
| Build | After configuration-only tasks | `pnpm run build && pnpm exec tsc --noEmit && pnpm db:generate` |

---

## Execution Plan

Tasks execute sequentially because the root package scripts and paths are shared between the relocations.

### Phase 1: Workspace relocation

```
T1 → T2 → T3 → T4
```

## Task Breakdown

### T1: Moving the frontend workspace

**What**: Move the application, HTML entry, public assets, Vite config, and review note under `frontend/`, then keep the root dev command serving that directory.
**Where**: `frontend/`
**Depends on**: None
**Reuses**: Existing `frontend/vite.config.ts`, root pnpm scripts, and proxy configuration.
**Requirement**: FDIR-01, FDIR-02

**Status**: Complete

**Done when**:

- [x] `src/`, `public/`, `index.html`, `vite.config.ts`, and `revisao-datas-internacao.txt` are under `frontend/`; no duplicate copies remain at the root.
- [x] Root `pnpm dev` starts Vite with `frontend/` as its application root, and the `/api` proxy still targets `127.0.0.1:3001`.
- [x] `backend/tests/workspace-layout.test.mjs` contains and passes its first two frontend-layout and dev-server checks (2 tests).
- [x] `pnpm exec tsc --noEmit` passes with the root `tsconfig.json`.

**Tests**: integration
**Gate**: Quick

**Commit**: Not created; this workspace is not a Git repository.

### T2: Publishing builds under `frontend/public/dist`

**What**: Configure the approved nested build output, copy public assets without recursing into `dist/`, and update Figma deploy scripts and ignore rules.
**Where**: `frontend/vite.config.ts`
**Depends on**: T1
**Reuses**: Vite's `build.outDir`, `build.copyPublicDir`, current `public/` assets, and existing Figma deploy scripts.
**Requirement**: FDIR-03, FDIR-04

**Status**: Complete

**Done when**:

- [x] `pnpm run build` writes `index.html`, bundled assets, and `favicon.png` to `frontend/public/dist/`.
- [x] The output contains no nested previous `dist/` tree.
- [x] Both Figma deploy scripts pass `frontend/public/dist/` as the build directory.
- [x] `backend/tests/workspace-layout.test.mjs` contains and passes its build-output and Figma-path checks; total workspace checks pass: 4.

**Tests**: integration
**Gate**: Full

**Commit**: Not created; this workspace is not a Git repository.

### T3: Moving the Prisma configuration

**What**: Move the Prisma config into `backend/` and keep root database commands using it.
**Where**: `backend/prisma.config.ts`
**Depends on**: T2
**Reuses**: Existing Prisma schema, migrations, seed, and root database scripts.
**Requirement**: FDIR-06

**Status**: Complete

**Done when**:

- [x] `backend/prisma.config.ts` points to `backend/prisma/schema.prisma`, `backend/prisma/migrations/`, and the backend seed.
- [x] The root database scripts explicitly load `backend/prisma.config.ts`.
- [x] `pnpm db:generate` succeeds and generates the client under `backend/generated/prisma/`.
- [x] `pnpm exec tsc --noEmit` passes.
- [x] `backend/tests/workspace-layout.test.mjs` confirms the backend Prisma config and generated-client path; total workspace checks pass: 5.

**Tests**: integration
**Gate**: Build

**Commit**: Not created; this workspace is not a Git repository.

### T4: Moving project documentation under `docs`

**What**: Move substantive project docs and TLC artifacts under `docs/`, keep root discovery bridges, and update links and paths.
**Where**: `docs/`
**Depends on**: T3
**Reuses**: Existing guides, specifications, `AGENTS.md`, `CLAUDE.md`, and `.figma/README.md`.
**Requirement**: FDIR-05, FDIR-07, FDIR-08, FDIR-09, FDIR-10

**Status**: Complete

**Done when**:

- [x] Project documentation and the former `.specs/` contents are physically stored under `docs/`; the root `README.md` links resolve to the moved guides.
- [x] `.specs/` resolves to `docs/specs/`, and TLC validation reaches the feature specs through that root path.
- [x] The substantive agent instructions are in `docs/AGENTS.md`; root `AGENTS.md` and `CLAUDE.md` remain minimal discovery bridges.
- [x] `revisao-datas-internacao.txt` remains under `frontend/` and no frontend API calls are introduced.
- [x] `backend/tests/workspace-layout.test.mjs` passes all ten checks, and existing API tests pass when the local API and database are available.

**Tests**: integration
**Gate**: Full

**Commit**: Not created; this workspace is not a Git repository.

## Checks

**Run workspace**: `pnpm run build && pnpm db:generate && node --test --test-reporter=tap backend/tests/workspace-layout.test.mjs`

**Run api**: `node --test --test-reporter=tap backend/tests/api-read.test.mjs`

**C1** - The frontend sources, entry point, public assets, Vite config, and review note are under `frontend/`, while shared root files remain at the root (FDIR-01, AC 1).
Proof: run workspace | `ok 1 - frontend files are grouped under frontend while shared root files remain`

**C2** - The root dev command serves the frontend shell and source module, and the Vite config preserves the API proxy target (FDIR-02, AC 2).
Proof: run workspace | `ok 2 - root development command serves frontend sources and preserves the API proxy`

**C3** - The production HTML, bundled assets, and favicon are present under `frontend/public/dist/` without nested build output (FDIR-03, AC 3).
Proof: run workspace | `ok 3 - build emits application assets and favicon under frontend/public/dist`

**C4** - Figma deploy and deploy-preview use `frontend/public/dist/` as their build directory (FDIR-04, AC 4).
Proof: run workspace | `ok 4 - Figma deploy scripts target frontend/public/dist`

**C5** - Root README links to the moved system and API guides under `docs/` (FDIR-05, AC 5).
Proof: run workspace | `ok 9 - root README links to the moved guides under docs`

**C6** - Prisma Client generation succeeds through the root database command using the backend configuration (FDIR-06, AC 1).
Proof: run workspace | `ok 5 - Prisma commands use the backend configuration and generate the client under backend/generated/prisma`

**C7** - Existing project documentation and feature specifications are physically stored under `docs/` (FDIR-07, AC 2).
Proof: run workspace | `ok 6 - project documentation and specifications are physically under docs`

**C8** - TLC validation resolves the feature spec from `docs/specs/` through the root `.specs/` compatibility path (FDIR-08, AC 3).
Proof: run workspace | `ok 7 - TLC specifications resolve and validate through the root compatibility path`

**C9** - The root agent-discovery files forward to the substantive instructions in `docs/AGENTS.md` (FDIR-09, AC 4).
Proof: run workspace | `ok 8 - root agent discovery forwards to instructions under docs`

**C10** - Frontend source remains independent of API and database calls (FDIR-10, AC 5).
Proof: run workspace | `ok 10 - frontend source remains independent of API calls`

**C11** - Existing read-only API behavior and diagnostics remain unchanged after the moves.
Proof: run api | `ok 7 - keeps actual GET routes read-only and diagnostics redacted`

## Handoff

**Settled mid-build**: User approved `frontend/public/dist/` as the build and deploy destination; selected direct output with explicit public asset copying that excludes `dist/`; accepted that the managed Figma Make preview may need external adjustment; chose `docs/specs/` with a root `.specs/` compatibility junction and minimal root agent discovery bridges.
**Dispatched**: Verifier returned findings on the workspace snapshot; no Git HEAD was available. Findings were addressed in the workspace and the named suites passed again. No second Verifier was dispatched.
**Walked**: Opened the local Vite page at `http://127.0.0.1:8443/`; the dashboard rendered. No binding captures exist for this feature.
**Git constraint**: The workspace is not a Git repository, so per-task commits, `check_proofs.py` at `HEAD`, `validate_verification.py`, and clean-tree verification cannot run. Do not initialize a repository or claim commits.
