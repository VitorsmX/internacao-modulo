# Controle de Internações

Aplicação React/Vite para acompanhar internações, com API Fastify e persistência PostgreSQL/Prisma. As telas Painel, Pacientes e Cadastro consultam e gravam dados pela API; o navegador chama `/api` no mesmo servidor Vite, sem receber o token da API. As listas de município e CID em Opções continuam locais e não persistentes.

## Início rápido

Requisitos declarados em `.mise.toml`: Node.js 22 e pnpm 10.34.3. Também é necessário ter um PostgreSQL acessível e uma base de desenvolvimento criada.

```powershell
pnpm install
Copy-Item .env.example .env
```

Configure `DATABASE_URL` no `.env`. Para iniciar a API, configure também `API_BEARER_TOKEN` com um segredo aleatório de pelo menos 32 bytes. O Vite usa esse token no proxy local para autenticar as chamadas à API; ele é adicionado no servidor, não no código enviado ao navegador. Não use dados ou credenciais de produção em ambiente local.

Em terminais separados:

```powershell
pnpm dev:api
pnpm dev
```

O Vite abre em `127.0.0.1:8443` por padrão e encaminha `/api` para a API, que escuta em `127.0.0.1:3001`. Esse proxy autenticado está restrito ao desenvolvimento local e não é autenticação de produção. Não exponha os servidores de desenvolvimento; um ambiente de produção exige uma estratégia própria de autenticação e implantação. Os passos de banco, importação, testes e os limites da aplicação estão em [docs/sistema.md](docs/sistema.md).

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
