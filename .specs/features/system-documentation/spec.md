# Documentação do sistema Specification

**Approved**: 2026-11-11 - user: "approve"

## Problem Statement

O projeto não tem um guia central que explique o funcionamento atual da interface, da API, do PostgreSQL e da importação CSV. A documentação existente cobre as rotas da API, mas não deixa claro que a interface ainda usa dados locais de demonstração e não lê nem grava no banco.

## Goals

- [x] Criar uma porta de entrada para quem precisa iniciar ou entender o projeto.
- [x] Documentar o estado real da aplicação, sua arquitetura, persistência, fluxos, instalação local, API, importação e limites de segurança.
- [x] Facilitar a manutenção sem expor segredos ou dados pessoais.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Conectar a interface ao PostgreSQL ou à API | Isso muda o comportamento do sistema, não é documentação. |
| Alterar autenticação, API, schema, importador ou interface | O escopo é documentar o comportamento existente. |
| Instruções de implantação em produção ou garantia de conformidade regulatória | O projeto não apresenta configuração de produção validada. |
| Reproduzir registros do CSV ou credenciais | A documentação não precisa divulgar dados pessoais nem segredos. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Idioma | Português do Brasil. | O pedido foi feito em português e a documentação existente segue esse idioma. | y - user requested documentation; project docs are Portuguese |
| Público | Desenvolvedores, operadores e usuários da interface. | O usuário escolheu documentar para ambos os públicos. | y - user selected both |
| Organização | README resumido com links e guia completo em `docs/sistema.md`; manter a referência atual da API. | O usuário escolheu esse formato e a documentação de endpoints já existe. | y - user selected readme-and-guide |
| Limitações existentes | Descrever explicitamente a separação da UI, API e banco, além de comportamentos demonstrativos ou sem persistência. | O usuário pediu que as limitações atuais fossem documentadas. | y - user confirmed |
| Fonte da verdade | Código, scripts, configuração, schema e migrações atuais; não inferir funcionalidades planejadas. | A documentação deve refletir o comportamento verificável do projeto. | y - confirmed from repository |

**Open questions:** none - all resolved or logged above.

## User Stories

### P1: Entender e iniciar o projeto ⭐ MVP

**User Story**: Como desenvolvedor ou operador, quero encontrar um guia central e comandos locais confiáveis para entender e iniciar cada parte do sistema.

**Why P1**: Sem um mapa do projeto e passos de inicialização, é difícil distinguir a interface de demonstração da API ligada ao banco.

**Acceptance Criteria**:

1. The `README.md` SHALL resumir o propósito do projeto, pré-requisitos, comandos essenciais e links para `docs/sistema.md` e `docs/api-pacientes.md`.
2. WHEN uma pessoa segue `docs/sistema.md` para iniciar o projeto THEN a documentação SHALL distinguir os terminais da interface e da API, identificar as variáveis de ambiente necessárias e apontar os comandos existentes no `package.json`.
3. The `docs/sistema.md` SHALL descrever os módulos visíveis da interface e identificar quais dados são apenas locais e temporários.
4. The `docs/sistema.md` SHALL descrever a arquitetura e o modelo de dados PostgreSQL/Prisma, incluindo as relações entre pacientes, clínicas e internações.
5. The `docs/sistema.md` SHALL descrever o formato de entrada CSV, as validações, o caminho esperado do arquivo e que uma nova execução pode inserir internações repetidas.
6. The `docs/sistema.md` SHALL apontar para a referência da API e documentar os limites da autenticação compartilhada e do uso local.
7. The documentation SHALL be written in Portuguese and SHALL NOT contain secrets, names, CPF/CNS, or clinical records from local configuration or data files.

**Independent Test**: Uma pessoa abre o README, segue seus links e encontra no guia os comandos, a arquitetura, os fluxos atuais e as limitações, sem precisar consultar o código para descobrir se a interface persiste no banco.

## Edge Cases

- IF um recurso mostrado pela interface não tiver integração com a API THEN a documentação SHALL identificá-lo como comportamento de demonstração ou em memória, sem descrevê-lo como persistido.
- IF a documentação mencionar importação de dados THEN ela SHALL avisar sobre reexecução e importações parciais para evitar sugerir que o seed é idempotente ou transacional por arquivo.
- IF um comando depender de variável ou serviço externo THEN a documentação SHALL nomear o pré-requisito sem mostrar valores secretos.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| DOCS-01 | P1: Entender e iniciar o projeto | Execute | Verified |
| DOCS-02 | P1: Entender e iniciar o projeto | Execute | Verified |
| DOCS-03 | P1: Entender e iniciar o projeto | Execute | Verified |
| DOCS-04 | P1: Entender e iniciar o projeto | Execute | Verified |
| DOCS-05 | P1: Entender e iniciar o projeto | Execute | Verified |
| DOCS-06 | P1: Entender e iniciar o projeto | Execute | Verified |
| DOCS-07 | P1: Entender e iniciar o projeto | Execute | Verified |

**Coverage**: 7 total, 7 verified; Tasks phase skipped because this documentation-only delivery has two obvious files.

## Differences from the source

Not applicable; this feature documents existing behavior and does not change application behavior.

## Sources

- `package.json` e `.mise.toml` - scripts do projeto e versões declaradas das ferramentas.
- `src/App.tsx` e `src/components/` - navegação, telas, armazenamento local e indicadores atuais.
- `server/api.ts` e `docs/api-pacientes.md` - autenticação e contrato HTTP.
- `prisma/schema.prisma`, `prisma.config.ts`, `prisma/seed.ts` e `prisma/migrations/` - persistência e importação.
- `.env.example`, `.gitignore` e `vite.config.ts` - configuração, proteção de segredos e proxy local.

## Success Criteria

- [x] O README leva aos guias completos e aos comandos de inicialização.
- [x] O guia cobre UI, API, banco, importação, configuração, validação e segurança com fidelidade ao código.
- [x] Não há comandos inventados, promessas de persistência não implementadas, segredos ou dados clínicos reproduzidos.
