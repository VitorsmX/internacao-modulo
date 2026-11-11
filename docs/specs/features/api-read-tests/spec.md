# Testes de leitura e autenticação da API

**Approved**: 2026-11-11 - user: "approve"

## Problem Statement

As rotas de leitura da API precisam ser verificadas contra a implementação e o PostgreSQL local sem alterar registros. Os testes devem comprovar autenticação, paginação, consulta por ID e filtro de status, sem expor dados pessoais nos resultados da conversa.

## Goals

- [ ] Verificar que as rotas GET protegidas rejeitam credenciais ausentes ou inválidas.
- [ ] Verificar listagem paginada, consultas por ID e filtro de status nas APIs de pacientes, clínicas e internações.
- [ ] Executar as verificações sem operações de escrita e sem imprimir dados identificáveis no relatório.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Criar, editar ou excluir registros | O escopo escolhido é somente leitura. |
| Alterar autenticação, autorização ou rotas da API | Esta entrega verifica o contrato atual; não amplia o produto. |
| Exibir nomes, CPF/CNS ou registros clínicos na conversa | Não é necessário para comprovar os critérios e minimiza exposição de dados pessoais. |
| Testes de interface, carga ou implantação | Fora do escopo de leitura e autenticação da API local. |

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Fonte dos dados | Usar o PostgreSQL local existente somente por rotas GET. | A validação precisa confirmar a integração real sem mutar o banco. | y - user selected local-readonly |
| Saída dos testes | Mostrar somente status, contagens e formato; não imprimir dados pessoais. | Respostas clínicas não precisam ser reproduzidas para provar os critérios. | y - user confirmed safe report |
| Disponibilidade da API | O servidor local deve estar ativo em `127.0.0.1:3001` durante a execução. | Esse é o endereço configurado pelo projeto para a API. | y - confirmed in server configuration |
| Credencial de teste | Ler `API_BEARER_TOKEN` do ambiente local sem imprimi-lo. | A API exige Bearer e o segredo não deve aparecer em logs ou resultados. | y - confirmed in API configuration |

**Open questions:** none - all resolved or logged above.

## User Stories

### P1: Verificar leitura protegida ⭐ MVP

**User Story**: Como pessoa responsável pela aplicação, quero testar as rotas de leitura autenticadas para confirmar que listagens e consultas retornam dados do banco local sem alterá-los.

**Why P1**: Autenticação e acesso de leitura são o escopo solicitado e o comportamento necessário para confirmar a integração com o banco.

**Acceptance Criteria**:

1. IF uma requisição GET a uma rota `/api` de pacientes, clínicas ou internações não enviar Bearer válido THEN o sistema SHALL responder com HTTP 401 e `error` igual a `UNAUTHORIZED`.
2. WHEN um Bearer válido consultar cada rota de coleção com `page=1&pageSize=1` THEN o sistema SHALL responder com HTTP 200, um array `data` com no máximo um item e `pagination` com `page=1`, `pageSize=1`, `total` inteiro não negativo e `totalPages` igual a `ceil(total / pageSize)`.
3. WHEN um Bearer válido consultar por ID um item retornado pela respectiva coleção THEN o sistema SHALL responder com HTTP 200 e o mesmo `id` do item consultado.
4. WHEN um Bearer válido consultar uma internação retornada pela coleção THEN o sistema SHALL incluir objetos `paciente` e `clinica` na resposta de detalhe.
5. WHEN um Bearer válido consultar internações com `status=Internado` THEN o sistema SHALL responder com HTTP 200 e cada item retornado SHALL ter `status` igual a `Internado`.
6. WHEN um Bearer válido consultar pacientes com um termo de busca sem correspondência THEN o sistema SHALL responder com HTTP 200, `data` vazio, `total=0` e `totalPages=0`.
7. The test suite SHALL issue only GET requests to the API and SHALL NOT print patient names, CPF/CNS, or clinical records.

**Independent Test**: Com a API local ativa, executar `node --test --test-reporter=tap tests/api-read.test.mjs` e verificar todos os critérios usando o PostgreSQL local; a saída contém somente resultados agregados e afirmações.

## Edge Cases

- IF a coleção estiver vazia THEN o sistema SHALL aceitar `data` vazio e `totalPages` igual a zero.
- IF o Bearer estiver ausente ou for inválido THEN o teste SHALL falhar se a resposta não for HTTP 401 com `error=UNAUTHORIZED`.
- WHEN um teste falhar THEN a saída SHALL identificar o critério e o endpoint sem incluir o corpo de resposta com dados pessoais.

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| APIREAD-01 | P1: Verificar leitura protegida | Execute | Verified |
| APIREAD-02 | P1: Verificar leitura protegida | Execute | Verified |
| APIREAD-03 | P1: Verificar leitura protegida | Execute | Verified |
| APIREAD-04 | P1: Verificar leitura protegida | Execute | Verified |
| APIREAD-05 | P1: Verificar leitura protegida | Execute | Verified |
| APIREAD-06 | P1: Verificar leitura protegida | Execute | Verified |
| APIREAD-07 | P1: Verificar leitura protegida | Execute | Verified |

**Coverage**: 7 total, 7 mapped to tasks, 0 unmapped; all verified.

## Differences from the source

Not applicable; this feature adds tests and does not change a visual or behavioral source.

## Sources

- `server/api.ts` - define endereço local, autenticação Bearer, rotas GET, paginação, campos de resposta e filtro de status.
- `docs/api-pacientes.md` - documenta as rotas e limites da API local.

## Success Criteria

- [ ] Todos os critérios de aceitação passam contra a API e o PostgreSQL locais.
- [ ] Nenhuma requisição de escrita é enviada pelo conjunto de testes.
- [ ] A saída de execução não contém nomes, CPF/CNS nem registros clínicos.
