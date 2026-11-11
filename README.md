# Controle de Internações

Aplicação React/Vite para acompanhar internações, com uma API Fastify e persistência PostgreSQL/Prisma. **No estado atual, a interface é uma demonstração independente:** ela usa dados locais em memória e não consome a API nem grava no banco. O banco é acessado pela API e pelo importador, não diretamente pela interface.

## Início rápido

Requisitos declarados em `.mise.toml`: Node.js 22 e pnpm 10.34.3. Também é necessário ter um PostgreSQL acessível e uma base de desenvolvimento criada.

```powershell
pnpm install
Copy-Item .env.example .env
```

Configure `DATABASE_URL` no `.env`. Para iniciar a API, configure também `API_BEARER_TOKEN` com um segredo aleatório de pelo menos 32 bytes. Não use dados ou credenciais de produção em ambiente local.

Em terminais separados:

```powershell
pnpm dev:api
pnpm dev
```

O Vite abre na porta `8443` por padrão. A API escuta em `127.0.0.1:3001`. Os passos de banco, importação, testes e os limites da aplicação estão em [docs/sistema.md](docs/sistema.md).

## Documentação

- [Guia do sistema](docs/sistema.md) — telas, arquitetura, instalação, banco, importação, testes, segurança e limitações.
- [Referência da API](docs/api-pacientes.md) — rotas, parâmetros, autenticação e exemplos.

## Comandos principais

| Comando | Uso |
| --- | --- |
| `pnpm dev` | Inicia o frontend Vite. |
| `pnpm dev:api` | Inicia a API Fastify em modo de desenvolvimento. |
| `pnpm db:generate` | Gera o Prisma Client. |
| `pnpm db:migrate` | Aplica ou cria migrações locais. |
| `pnpm db:seed` | Importa o CSV configurado pelo seed para o banco. Reexecutar pode duplicar internações. |
| `pnpm run build` | Gera a build de produção do frontend. |
| `node --test --test-reporter=tap backend/tests/api-read.test.mjs` | Executa os testes HTTP de leitura. Requer API, PostgreSQL e token configurados. |

O projeto não está pronto para uso clínico em produção. Consulte as limitações de autenticação, persistência e segurança no [guia do sistema](docs/sistema.md).
