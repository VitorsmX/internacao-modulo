# Organização de arquivos entre frontend e backend

**Approved**: 2026-11-11 - user: "approve; backend-only"

## Problem Statement

Os arquivos de interface, API, persistência e testes ficam atualmente em pastas de primeiro nível pouco distintas. A saída gerada do Prisma está dentro de `src`, e as instruções de execução/documentação dependem dos caminhos atuais. A configuração Figma Make exige que o frontend permaneça na raiz, então a reorganização precisa separar o backend sem romper o preview gerenciado.

## Goals

- [ ] Agrupar API, persistência, testes e dados locais do backend em `backend/`, mantendo os caminhos canônicos do frontend na raiz para compatibilidade com Figma Make.
- [ ] Manter os comandos e dependências do pnpm na raiz para preservar o fluxo de trabalho atual.
- [ ] Corrigir todos os caminhos de ferramentas, geração do Prisma, importação CSV, testes e documentação afetados.
- [ ] Preservar comportamento: a interface continua usando dados locais em memória e não passa a chamar a API.
- [ ] Manter o CSV de dados local em `backend/data/` e impedir que arquivos CSV desse diretório sejam adicionados ao Git.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Conectar a interface à API ou ao PostgreSQL | Mudaria o comportamento do sistema; o usuário pediu organização de arquivos. |
| Dividir o projeto em pacotes pnpm independentes | O usuário escolheu manter pacote e comandos na raiz. |
| Alterar rotas, autenticação, schema ou comportamento de importação | Não é necessário para separar os diretórios. |
| Alterar ou imprimir o conteúdo do CSV | O CSV pode conter dados pessoais; apenas sua localização será alterada. |
| Incluir os dados CSV no controle de versão | O usuário escolheu ignorar CSVs em `backend/data/`. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Estrutura de pastas | `backend/` para a API e recursos de backend; frontend e arquivos de build continuam em seus caminhos canônicos na raiz. `package.json`, lockfile e comandos pnpm também ficam na raiz. | Preserva o ambiente Figma Make e a instalação única. | y - user selected backend-only after compatibility review |
| Arquivos frontend | Manter `src/`, `index.html`, `public/` e `vite.config.ts` na raiz. | `.figma/make/dev.json` espera `src/**/*` e o preview de implantação espera `dist/` na raiz. | y - user selected backend-only after compatibility review |
| Arquivos backend | Mover `server/`, `prisma/` e `tests/` para `backend/`; gerar Prisma Client em `backend/generated/prisma/`. | Separa API, persistência, testes e código gerado da árvore frontend. | y - user selected backend-only |
| Arquivo CSV | Mover sem ler nem exibir para `backend/data/dados_internacao.csv` e ignorar CSVs nesse diretório. | O usuário confirmou a localização backend e proteção por `.gitignore`; o arquivo pode conter dados pessoais. | y - user selected move-ignore |
| Comportamento | Não ligar componentes do frontend às rotas da API nem mudar funcionalidades. | O usuário confirmou preservar o comportamento. | y - user confirmed |
| Controle de versão | Não há repositório Git nesta pasta. Não é possível criar commits ou provas vinculadas a `HEAD`. | Confirmado pelo estado local do workspace. | y - verified in environment |

**Open questions:** none - all resolved or logged above.

## User Stories

### P1: Localizar e executar cada camada ⭐ MVP

**User Story**: Como desenvolvedor, quero encontrar claramente os arquivos do frontend e do backend para entender, executar e manter cada camada sem alterar o comportamento da aplicação.

**Why P1**: A separação explícita reduz confusão entre a interface demonstrativa e a API persistida e é o objetivo central do pedido.

**Acceptance Criteria**:

1. The repository SHALL keep the frontend application entry files `src/`, `index.html`, `public/`, and `vite.config.ts` at their current root-level paths and SHALL place backend API, Prisma schema/migrations/seed, generated client, API tests, and local CSV data under `backend/`.
2. WHEN o Vite é iniciado pelos scripts pnpm existentes THEN o sistema SHALL continue a servir o `index.html` da raiz, resolver o código em `src/` e preservar o proxy `/api` para `127.0.0.1:3001`.
3. WHEN `pnpm dev:api` inicia o servidor THEN o sistema SHALL executar a API a partir de `backend/server/` e o servidor SHALL continuar escutando em `127.0.0.1:3001`.
4. WHEN os comandos Prisma existentes são executados THEN o sistema SHALL encontrar o schema e as migrações em `backend/prisma/` e gerar/importar o Prisma Client em `backend/generated/prisma/`.
5. WHEN `pnpm db:seed` é executado THEN o sistema SHALL procurar o CSV em `backend/data/dados_internacao.csv` e manter as validações e comportamento de importação atuais.
6. The `.gitignore` SHALL exclude CSV files located in `backend/data/` without ignoring non-CSV documentation placed there.
7. WHEN a suíte de leitura da API é executada THEN o sistema SHALL encontrar os testes em `backend/tests/` e manter todas as asserções atuais.
8. The documentation SHALL reference the new paths and SHALL continue to state that the frontend does not consume the API or persist its local demo state.
9. The system SHALL preserve the current user-visible behavior and SHALL NOT introduce frontend API calls as part of this reorganization.

**Independent Test**: Instalar dependências uma única vez na raiz; gerar Prisma Client e buildar; iniciar UI e API pelos comandos existentes; verificar que health/API ainda respondem, testes de leitura passam e telas continuam sem integração ao banco.

## Edge Cases

- IF Prisma Client ainda estiver na antiga `src/generated/prisma` THEN a reorganização SHALL remover essa saída gerada da árvore frontend após confirmar que não há dependências dela no frontend.
- IF o CSV existir no local atual THEN a mudança de caminho SHALL preservá-lo byte a byte e não SHALL imprimir seu conteúdo.
- IF o CSV for ignorado pelo Git THEN a documentação SHALL indicar seu caminho local e não sugerir que ele vem do controle de versão.
- IF referências internas ou comandos apontarem para caminhos anteriores THEN a reorganização SHALL atualizá-los antes da validação final.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| LAYOUT-01 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-02 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-03 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-04 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-05 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-06 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-07 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-08 | P1: Localizar e executar cada camada | Execute | Complete |
| LAYOUT-09 | P1: Localizar e executar cada camada | Execute | Complete |

**Coverage**: 9 total, 9 implemented; no acceptance criteria remain pending.

## Differences from the source

Not applicable; this is a repository organization change without a new visual or product behavior source.

## Sources

- `package.json`, `vite.config.ts`, `tsconfig.json`, `prisma.config.ts` - current commands and path-dependent tool configuration.
- `src/`, `backend/server/`, `backend/prisma/`, `backend/tests/`, `backend/generated/prisma/` - frontend and backend code locations.
- `README.md`, `docs/sistema.md`, `docs/api-pacientes.md` - current setup and path references.
- User decision in this conversation - backend-only folder split to preserve Figma Make, root pnpm scripts, CSV move and ignore, behavior preserved.

## Success Criteria

- [x] Source tree groups backend files under `backend/` while preserving root frontend paths required by Figma Make; root package manager files remain in place with only necessary path updates.
- [x] Existing pnpm development, Prisma, build and API-read test workflows pass with updated file locations.
- [x] The CSV remains local, is not printed, and is ignored by `.gitignore`.
- [x] No changes introduce API requests from the frontend or change user-visible behavior.

**Verification**: `pnpm db:generate`, `pnpm exec tsc --noEmit`, and `pnpm run build` succeeded; the API read-only HTTP suite passed 7/7 tests after starting the local API. The build still reports an existing CSS `@import` ordering warning.
