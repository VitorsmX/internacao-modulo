# Controle de Internações

Aplicação React e Vite para registrar internações e acompanhar custos de AIH, com API Fastify e PostgreSQL via Prisma. O Painel mostra a soma, a média e a cobertura dos valores informados. A tela Internações reúne histórico, edição, pendências e exportação.

## Execução local

Use as versões declaradas em `.mise.toml` e um PostgreSQL acessível. Instale com `pnpm install`, copie `.env.example` para `.env` e configure a conexão e o token. Gere o cliente com `pnpm db:generate` e aplique as migrações existentes com `pnpm exec prisma migrate deploy --config backend/prisma.config.ts`. O comando `pnpm db:migrate` é para desenvolvimento de migrações.

Execute `pnpm dev:api` e `pnpm dev` em terminais separados. O frontend abre em [127.0.0.1:8443](http://127.0.0.1:8443) e encaminha `/api` para a API em `127.0.0.1:3001`. Para servir a build local, execute `pnpm run build` e depois `pnpm run preview --host 127.0.0.1`.

Configure `LOCAL_AUTH_FILE` para habilitar login por perfil no navegador. Com esse modo ativo, o proxy não encaminha o Bearer do serviço em chamadas do navegador. Use uma base fictícia quando executar o modo de demonstração somente com Bearer. [Guia do sistema](docs/sistema.md)

## Importação e testes

O comando `pnpm db:seed` importa o CSV padrão. Para validar um CSV contra o dump PostgreSQL, execute `pnpm db:seed -- --csv "caminho/dados_internacao.csv" --sql "caminho/internacao_banco.sql"`. O importador reconcilia as internações, insere as novas em uma transação e preserva as edições em registros já importados.

Com a API e a base de teste em execução, rode `node --import tsx --test backend/tests/*.test.mjs frontend/tests/*.test.mjs`. Use `pnpm exec tsc --noEmit` para verificar os tipos. [Referência da API](docs/api-pacientes.md)
