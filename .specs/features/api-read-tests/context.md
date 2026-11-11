# Testes de leitura e autenticação da API Context

**Gathered:** 2026-11-11
**Spec:** `.specs/features/api-read-tests/spec.md`
**Status:** Complete; design skipped

---

## Feature Boundary

Verificar por HTTP as rotas GET autenticadas de pacientes, clínicas e internações, usando a API e o PostgreSQL locais em modo somente leitura. Não alterar o contrato nem os dados da aplicação.

---

## Implementation Decisions

### Fonte de dados e operações

- O usuário escolheu consultar o banco PostgreSQL local existente, somente por leitura; não enviar operações de escrita.

### Dados pessoais no relatório

- Embora tenha selecionado inicialmente exibição de dados pessoais, o usuário confirmou que a conversa deve mostrar somente status, contagens e formato; registros completos podem ser conferidos no terminal local.
- Não imprimir nomes, CPF/CNS ou detalhes identificáveis nos resultados dos testes.

### Autenticação e execução

- Usar o Bearer já configurado no ambiente local, sem imprimir ou registrar o segredo.
- A API local deve estar ativa em `127.0.0.1:3001`.

### Agent's Discretion

- Escolher o runner de testes local mais simples que permita usar HTTP e não exija dependências adicionais.
- Em falhas, identificar o critério e a rota sem incluir payloads pessoais.

### Declined / Undiscussed Gray Areas → Assumptions

- A resposta HTTP da API local é a fronteira de teste; testes de interface, carga, disponibilidade externa e banco de produção ficam fora do escopo.

---

## Specific References

- O usuário escolheu explicitamente os testes de leitura/listagem e autenticação das APIs.
- O usuário aprovou consultas somente de leitura ao banco local e relatório sem dados pessoais identificáveis.

## Deferred Ideas

- Testes de criação, atualização e exclusão exigiriam dados isolados e autorização de escopo separada.
