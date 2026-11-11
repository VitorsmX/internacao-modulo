# Organização do frontend em `frontend/`

**Approved**: 2026-11-11 - user: "Aprovar especificação"

## Problem Statement

O frontend e sua configuração Vite ainda ficam misturados aos arquivos da raiz, enquanto a API já está separada em `backend/`. A reorganização deve criar uma pasta `frontend/`, colocar a documentação do projeto em `docs/` e manter os comandos pnpm e configurações compartilhadas na raiz.

## Goals

- [ ] Mover o código, a entrada HTML, os assets públicos e a configuração Vite para `frontend/`.
- [ ] Manter os comandos pnpm na raiz e gerar o build em `frontend/public/dist/`.
- [ ] Colocar a configuração Prisma dentro de `backend/` e preservar os comandos de banco existentes.
- [ ] Reunir a documentação do projeto em `docs/`, preservando a descoberta das instruções de agentes e o funcionamento das ferramentas TLC.
- [ ] Preservar o comportamento atual da interface e da API.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Conectar a interface à API ou ao PostgreSQL | A solicitação é de organização de arquivos, não de integração funcional. |
| Mover `package.json`, lockfile, dependências, variáveis de ambiente ou `tsconfig.json` | O usuário determinou que permaneçam na raiz. |
| Alterar contratos, autenticação, schema, migrações ou dados importados | Não é necessário para reorganizar os diretórios. |
| Garantir compatibilidade do preview gerenciado do Figma Make com a nova pasta `frontend/` | O usuário aceitou que essa integração pode exigir ajuste externo. |
| Mover a skill TLC de `.github/skills/tlc-spec-driven/` ou arquivos de `node_modules/` | O usuário os excluiu explicitamente da reorganização de documentação. |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Arquivos a manter na raiz | Manter `.env`, `.env.example`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `.gitignore`, `.gitattributes`, `node_modules/`, `.github/skills/tlc-spec-driven/` e `README.md`; manter também `.mise.toml` e `.figma/` como configuração compartilhada. | O usuário enumerou os arquivos que não devem entrar em `frontend/` ou `backend/`; os dois últimos sustentam o toolchain e o Figma Make. | y - user confirmed list and scope |
| Arquivos de interface | Mover `src/`, `public/`, `index.html`, `vite.config.ts` e `revisao-datas-internacao.txt` para `frontend/`. | Especificado pelo usuário. | y - user specified |
| Destino do build | Usar `frontend/public/dist/` como destino final do build e dos scripts de publicação; incluir os assets públicos sem copiar a saída para dentro dela. | O usuário confirmou `frontend/public/dist` como saída oficial e destino do preview. | y - user selected frontend-public-dist |
| Configuração Prisma | Mover `prisma.config.ts` para `backend/` e adaptar os scripts pnpm da raiz. | Especificado pelo usuário; comandos devem continuar acessíveis da raiz. | y - user specified |
| Documentação e TLC | Armazenar documentos, incluindo `.specs/features/`, fisicamente em `docs/`; usar `docs/specs/` e um ponto de compatibilidade `.specs/` na raiz para manter a skill operável. | Atende à organização pedida e mantém os caminhos esperados pelos scripts TLC. | y - user selected docs-with-bridges |
| Instruções dos agentes | Armazenar o conteúdo de `AGENTS.md` em `docs/AGENTS.md` e manter arquivos ponte mínimos na raiz. | A descoberta das instruções depende dos nomes de arquivo na raiz. | y - user selected docs-with-bridges |
| Figma Make | Adaptar os comandos e caminhos de build que estão no projeto, mas não exigir que o preview gerenciado suporte `frontend/`. | O usuário escolheu mover mesmo aceitando possível necessidade de ajuste externo. | y - user selected move-accept-risk |
| Controle de versão | Não haverá commits ou provas vinculadas a `HEAD` porque o diretório de trabalho não é um repositório Git. | `git rev-parse --show-toplevel` não encontrou um repositório. | y - verified in environment |

**Open questions:** none - all resolved or logged above.

## User Stories

### P1: Executar o frontend pela nova pasta ⭐ MVP

**User Story**: Como desenvolvedor, quero manter os arquivos de interface em `frontend/` e continuar usando os comandos pnpm da raiz para executar, compilar e visualizar o projeto.

**Why P1**: A nova organização do frontend é o objetivo principal e deve manter o fluxo de desenvolvimento funcional.

**Acceptance Criteria**:

1. The repository SHALL place `src/`, `public/`, `index.html`, `vite.config.ts`, and `revisao-datas-internacao.txt` under `frontend/` while keeping the user-designated package, dependency, environment, and shared configuration files at the root.
2. WHEN `pnpm dev` is run from the project root THEN Vite SHALL serve `frontend/index.html`, resolve the application from `frontend/src/`, and preserve the existing `/api` proxy to `127.0.0.1:3001`.
3. WHEN `pnpm build` is run from the project root THEN the complete production build SHALL be written to `frontend/public/dist/`, including the application shell, generated assets, and the existing public favicon.
4. WHEN a Figma Make deploy or deploy-preview script runs THEN it SHALL use `frontend/public/dist/` as its build directory.
5. The root `README.md` SHALL continue to document the root pnpm commands and link to the documentation under `docs/`.

**Independent Test**: Start Vite through the root script, request the application shell, build from the root, and verify that the build and favicon exist at the specified destination.

### P1: Preserve backend and documentation workflows

**User Story**: Como desenvolvedor, quero encontrar a configuração do banco e a documentação nos diretórios definidos sem perder os comandos já existentes.

**Why P1**: Movimentar apenas os diretórios visíveis, sem atualizar as ferramentas e referências, deixaria os fluxos de banco, documentação e TLC quebrados.

**Acceptance Criteria**:

1. WHEN a Prisma command is run from the project root THEN the existing database scripts SHALL load `backend/prisma.config.ts` and the schema, migrations, and seed from `backend/prisma/`.
2. The system SHALL store the project's documentation, including the former `.specs/features/` files and the substantive agent instructions, under `docs/`, while keeping the root `README.md`, TLC skill, and `node_modules/` in their specified locations.
3. WHEN a TLC validation script is run from the project root THEN the root `.specs/` compatibility path SHALL resolve to the feature artifacts stored under `docs/specs/`.
4. The root agent-discovery files SHALL forward to `docs/AGENTS.md` without duplicating the full instructions.
5. The frontend SHALL retain its current user-visible behavior and SHALL NOT gain API or database calls as part of this reorganization.

**Independent Test**: Generate the Prisma Client through the existing root command, validate the feature specification through the root `.specs/` path, and inspect frontend imports to confirm no API integration was introduced.

## Edge Cases

- IF a prior `frontend/public/dist/` exists before a new build THEN the build process SHALL replace its generated output without recursively copying the old build into itself.
- IF Vite copies files from `frontend/public/` THEN the build process SHALL include the existing static assets in the final build while excluding build-output recursion.
- IF the Figma Make preview assumes a root-level `src/` or `dist/` THEN project documentation SHALL state that the managed preview may need external adjustment; root pnpm development and build commands SHALL still work.
- IF `.specs/` compatibility is unavailable THEN TLC validation SHALL fail visibly rather than silently skipping the feature artifacts.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| FDIR-01 | P1: Executar o frontend pela nova pasta | Tasks | Complete |
| FDIR-02 | P1: Executar o frontend pela nova pasta | Tasks | Complete |
| FDIR-03 | P1: Executar o frontend pela nova pasta | Tasks | Complete |
| FDIR-04 | P1: Executar o frontend pela nova pasta | Tasks | Complete |
| FDIR-05 | P1: Executar o frontend pela nova pasta | Tasks | Complete |
| FDIR-06 | P1: Preservar backend e documentação | Tasks | Complete |
| FDIR-07 | P1: Preservar backend e documentação | Tasks | Complete |
| FDIR-08 | P1: Preservar backend e documentação | Tasks | Complete |
| FDIR-09 | P1: Preservar backend e documentação | Tasks | Complete |
| FDIR-10 | P1: Preservar backend e documentação | Tasks | Complete |

**Coverage**: 10 total, all mapped to execution checks and complete.

## Differences from the source

Not applicable; this is a repository organization change without a new visual or product behavior source.

## Sources

- User request and confirmed decisions in this conversation: move frontend files to `frontend/`, move project documentation to `docs/`, place `dist` in `frontend/public/`, keep package commands at root, and move `prisma.config.ts` to `backend/`.
- `package.json`, `tsconfig.json`, `frontend/vite.config.ts`, `backend/prisma.config.ts` - current commands and path-dependent configuration.
- `.figma/make/dev.json`, `.figma/make/deploy`, `.figma/make/deploy-preview` - current managed development and deployment assumptions.
- `AGENTS.md`, `CLAUDE.md`, `docs/AGENTS.md`, `docs/figma-make.md`, `.specs/`, `docs/` - current project documentation and discovery paths.
- `frontend/public/` and `frontend/public/dist/` - static assets and build output.

## Success Criteria

- [x] Root development, build, preview, Prisma generation, and API test workflows use the new paths.
- [x] Build output and public assets exist under `frontend/public/dist/`, with no self-copy or recursive output.
- [x] Project documentation is physically under `docs/` except the user-designated root README, the TLC skill, and `node_modules/`.
- [x] TLC validation still reaches specs stored under `docs/specs/`.
- [x] No changes add frontend API calls or change user-visible application behavior.
