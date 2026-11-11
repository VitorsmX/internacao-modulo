# Documentação do sistema Context

**Gathered:** 2026-11-11
**Spec:** `.specs/features/system-documentation/spec.md`
**Status:** Complete

---

## Feature Boundary

Documentar em português o comportamento implementado do projeto para desenvolvimento, operação e uso da interface. Criar README como entrada e guia do sistema em `docs/sistema.md`; manter a documentação de endpoints já existente como referência da API.

---

## Implementation Decisions

### Público e estrutura

- O usuário escolheu documentação destinada a desenvolvedores/operadores e também a usuários da interface.
- O usuário escolheu um README resumido com links para um guia completo em `docs/sistema.md`.
- A referência `docs/api-pacientes.md` permanece como documentação específica dos endpoints.

### Limitações atuais

- O usuário solicitou que as limitações reais fossem documentadas.
- O código confirma que a interface usa dados em memória e não chama a API. A API Fastify acessa o PostgreSQL separadamente.
- A documentação deve apontar campos sem persistência, indicadores estáticos e ações que não são integradas como estão no código, sem alterar esses comportamentos.

### Dados e segurança

- Descrever o importador CSV e alertar que ele insere uma internação por linha e que reexecutar pode duplicar registros; falhas por linha não desfazem registros já importados.
- Não incluir credenciais, nomes, CPF/CNS nem linhas do CSV na documentação.
- Distinguir uso local da API e prontidão para produção.

### Agent's Discretion

- Organizar o guia com sumário, passos de configuração, arquitetura, fluxos, modelo de dados, importação, API, testes, limitações e solução de problemas.
- Reutilizar comandos e limites observados no código e nos manifests.

### Declined / Undiscussed Gray Areas → Assumptions

- O idioma será português do Brasil, seguindo o pedido e os documentos atuais.
- As instruções são para ambiente local; implantação produtiva está fora de escopo porque não há configuração de produção validada.

---

## Specific References

- O usuário pediu “documente o sistema inteiro”.
- O usuário confirmou o público “Ambos: operação/desenvolvimento e uso da interface”.
- O usuário confirmou “README resumido + guia completo em docs/sistema.md”.
- O usuário confirmou a inclusão das limitações atuais.

## Deferred Ideas

- Ligar a interface às rotas persistidas da API e substituir o conjunto de dados local.
- Implementar autenticação de usuário, autorização por perfil, auditoria e configuração segura para produção.
