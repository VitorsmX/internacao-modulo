# Organização do frontend em `frontend/` Design

**Spec**: `.specs/features/frontend-directory-layout/spec.md`
**Status**: Approved

---

## Architecture Overview

Os comandos e dependências continuam na raiz. O Vite usa `frontend/` como raiz da aplicação, enquanto a API e o Prisma continuam em `backend/`. A saída da compilação é `frontend/public/dist/`; a cópia de assets públicos exclui `dist/` para evitar recursão. A documentação fica fisicamente em `docs/`, com um junction `.specs/` na raiz para manter a compatibilidade das ferramentas TLC.

```mermaid
flowchart TD
    P[pnpm scripts na raiz] --> V[Vite com raiz frontend/]
    V --> S[frontend/src e frontend/index.html]
    V --> A[frontend/public]
    V --> O[frontend/public/dist]
    P --> PR[Prisma com backend/prisma.config.ts]
    PR --> B[backend/prisma]
    T[TLC tools] --> L[.specs/ junction]
    L --> D[docs/specs]
    D --> R[Documentação e histórico de especificações]
```

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| Scripts pnpm | `package.json` | Mantê-los na raiz e ajustar apenas os caminhos de Vite e Prisma. |
| Configuração Vite | `frontend/vite.config.ts` | Configurar `frontend/` como raiz e resolver `site.json` a partir da raiz compartilhada. |
| Cópia estática Vite | `frontend/public/` | Manter como origem de assets e copiar seus itens para o build, omitindo a pasta de saída `dist/`. |
| Scripts Figma Make | `.figma/make/deploy` e `.figma/make/deploy-preview` | Manter na raiz e atualizar o destino informado a `figma make`. |
| Configuração Prisma | `backend/prisma.config.ts` | Carregar explicitamente com `--config` nos scripts da raiz. |
| Scripts TLC | `.github/skills/tlc-spec-driven/scripts/` | Não alterar; fornecer `.specs/` como junction para `docs/specs/`. |

### Integration Points

| System | Integration Method |
| --- | --- |
| Vite | Executar da raiz com `frontend/` como root; preservar proxy `/api`. |
| Prisma | Executar da raiz com `--config backend/prisma.config.ts`. |
| Figma Make | Apontar deploys para `frontend/public/dist/`; documentar a limitação de paths de origem no preview gerenciado. |
| TLC | Armazenar artefatos em `docs/specs/` e manter `.specs/` como junction de compatibilidade. |
| TypeScript | Manter `tsconfig.json` na raiz e atualizar os caminhos de alias e include para os novos diretórios. |

## Components

### Root project configuration

- **Purpose**: Manter instalação única e comandos de desenvolvimento, build, Prisma e teste acessíveis da raiz.
- **Location**: `package.json`, `tsconfig.json`, `.gitignore`.
- **Interfaces**: Scripts pnpm existentes; Prisma Client gerado; checagem TypeScript.
- **Dependencies**: Dependências instaladas na raiz.
- **Reuses**: Scripts e versões já declarados.

### Frontend workspace

- **Purpose**: Conter aplicação, entrada HTML, assets públicos, configuração Vite e saída do build.
- **Location**: `frontend/`.
- **Interfaces**: Vite dev/preview e `frontend/public/dist/`.
- **Dependencies**: Vite, plugins e dependências de UI na raiz.
- **Reuses**: Configuração atual do Vite, incluindo proxy `/api` e plugins Figma.

### Documentation workspace

- **Purpose**: Conter guias, instruções substantivas e artefatos TLC.
- **Location**: `docs/`, incluindo `docs/specs/`.
- **Interfaces**: Links relativos a partir do README, scripts de validação via `.specs/`.
- **Dependencies**: Junction `.specs/` para `docs/specs/`; ponteiros de agente na raiz.
- **Reuses**: Conteúdo dos documentos existentes, atualizado para os novos caminhos.

### Backend Prisma configuration

- **Purpose**: Agrupar a configuração Prisma junto dos recursos do backend.
- **Location**: `backend/prisma.config.ts`.
- **Interfaces**: Scripts `db:generate`, `db:migrate` e `db:seed` na raiz.
- **Dependencies**: Prisma CLI e configuração raiz `.env`.
- **Reuses**: Schema, migrações e seed existentes.

## Data Models

Not applicable. This feature changes file locations and tool paths only.

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Build output points inside `public/` | Disable Vite's automatic public copy and copy assets while excluding the output directory. | Build completes without recursively copying its previous output. |
| Build or database command uses an old path | Update root scripts and verify each configured workflow. | Failure is caught before completion rather than silently retaining stale paths. |
| `.specs/` junction cannot be created or does not resolve | Stop the move and report the filesystem limitation; do not leave TLC artifacts inaccessible. | User can decide an alternate documentation/tooling layout. |
| Managed Figma preview assumes root `src/` or `dist/` | Keep root pnpm workflows working and document the accepted external compatibility risk. | Preview may need configuration outside this project. |

## Risks & Concerns

| Concern | Location | Impact | Mitigation |
| --- | --- | --- | --- |
| Managed Figma Make expects frontend source/config at root. | `.figma/make/dev.json`, `.figma/make/deploy-preview` | Preview HMR or deployment may not follow the relocated frontend. | Update deployment build path, verify local Vite scripts, and document the externally accepted preview risk. |
| Vite plugin resolves shared `package.json` and dependencies relative to its config file. | `frontend/vite.config.ts` | Vite cannot start when the manifest and `node_modules/` remain at root. | Resolve both through the parent workspace directory and exercise the real dev server in the integration test. |
| Vite output is nested under the public assets directory. | `frontend/vite.config.ts` | Automatic copying can duplicate an existing output tree. | Set `copyPublicDir: false` and copy public assets explicitly while excluding `public/dist/`. |
| TLC scripts assume `.specs/` at project root. | `.github/skills/tlc-spec-driven/scripts/` | Validation and proof generation stop finding feature files after relocation. | Keep the tools unchanged and provide a root junction to `docs/specs/`. |
| Workspace has no Git repository. | Project root | TLC commit and HEAD-based proof gates cannot complete. | Run available validation/build/test commands and clearly report that commits and HEAD proof checks are unavailable. |

## Tech Decisions

### Build approach

- **Selected**: Configure Vite to emit directly into `frontend/public/dist/`, disable its automatic public-directory copy, and copy public assets explicitly while excluding `dist/`. The user approved this approach.
- **Not selected**: Build to a temporary sibling directory and move the bundle into `frontend/public/dist/` afterward. This retains Vite's normal asset copy, but adds a staging and replacement step.

| Decision | Choice | Rationale |
| --- | --- | --- |
| Build destination within `public/` | Set Vite `outDir` to `public/dist`, disable `copyPublicDir`, then explicitly copy entries from `public/` excluding `dist/`. | Uses the user-approved final path and prevents output recursion while preserving public assets. |
| Root invocation | Keep `package.json` at root and point Vite at `frontend/`; pass the Prisma config explicitly. | Preserves the requested root package workflow. |
| TLC storage | Move `.specs/` contents to `docs/specs/` and use a root directory junction. | Stores actual documentation under `docs/` without changing the excluded TLC skill. |
| Agent instructions | Store substantive instructions in `docs/AGENTS.md`; retain root `AGENTS.md`/`CLAUDE.md` as minimal discovery bridges. | Preserves automatic agent instruction loading. |
| Figma compatibility | Update repository-controlled build paths but do not promise managed preview support for nested source paths. | The user accepted possible external adjustment. |

---
