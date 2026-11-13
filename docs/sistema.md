# Guia do sistema

Este guia descreve o que o código implementa hoje. Ele não representa funcionalidades planejadas nem substitui uma revisão técnica, clínica ou de segurança.

## Sumário

- [Visão geral e estado atual](#visão-geral-e-estado-atual)
- [Arquitetura](#arquitetura)
- [Interface](#interface)
- [API](#api)
- [Banco de dados](#banco-de-dados)
- [Configuração e execução local](#configuração-e-execução-local)
- [Importação do CSV](#importação-do-csv)
- [Testes e build](#testes-e-build)
- [Segurança e limites](#segurança-e-limites)
- [Solução de problemas](#solução-de-problemas)
- [Mapa do código](#mapa-do-código)

## Visão geral e estado atual

O projeto contém três partes que ainda não formam um fluxo integrado:

1. **Interface web:** aplicação React com dados de demonstração e alterações temporárias no estado do navegador.
2. **API:** servidor Fastify que consulta e altera dados no PostgreSQL por meio do Prisma.
3. **Importador:** script Prisma que lê `dados_internacao.csv` e grava pacientes, clínicas e internações.

O frontend fica em `frontend/`. A API, o schema, as migrações, o seed, o cliente Prisma gerado, a configuração Prisma e os testes ficam em `backend/`; os comandos pnpm continuam sendo executados na raiz. O build é gerado em `frontend/public/dist/`.

Os scripts de desenvolvimento e publicação do repositório foram atualizados para os novos caminhos. O preview gerenciado do Figma Make pode ainda exigir configuração externa, pois pode assumir que `src/` e `vite.config.ts` ficam na raiz.

O frontend **não chama as rotas da API**. Portanto, os dados vistos nas telas não são os registros do PostgreSQL. As alterações feitas na interface se perdem ao recarregar ou fechar a página. O proxy `/api` do Vite está configurado para desenvolvimento, mas isso, por si só, não conecta a interface à API.

Esta aplicação funciona como módulo de um sistema hospedeiro que já mantém o cadastro e a identidade dos usuários. O schema deste módulo não possui tabelas locais de usuários ou sessões; a integração da autenticação com o sistema hospedeiro fica para uma etapa futura. Até essa integração, a API continua protegida pelo token Bearer configurado no ambiente.

## Arquitetura

```text
Navegador
  └─ Interface React
       └─ estado local de demonstração (não persistido)

Cliente HTTP
  └─ API Fastify em 127.0.0.1:3001
       └─ autenticação Bearer e validação
            └─ Prisma + adaptador PostgreSQL
                 └─ PostgreSQL

Vite em :8443 -- proxy de desenvolvimento /api --> Fastify em :3001
```

O último caminho é uma capacidade do servidor de desenvolvimento; a interface atual não faz chamadas `/api`.

Tecnologias e versões principais declaradas no projeto:

- Node.js 22 e pnpm 10.34.3, em `.mise.toml`.
- React 19, Vite 8, TypeScript, Tailwind CSS 4.
- Fastify 5, Prisma 7 e PostgreSQL.

## Interface

A navegação oferece quatro telas:

### Painel

Exibe cartões, gráficos e uma tabela de indicadores por clínica. Os indicadores, os dados dos gráficos e a contagem exibida são constantes definidas no código. Os filtros de datas e prestador alteram os controles da tela, mas não recalculam esses indicadores. A exportação gera um CSV desses valores estáticos.

### Cadastro

Apresenta um formulário de nova internação. O formulário inclui informações pessoais, da solicitação e da internação. Ao enviar, a aplicação guarda temporariamente em memória apenas os campos usados pelo modelo local da lista de pacientes. Não envia o formulário para a API ou para o banco. Alguns campos do formulário, como nascimento, gênero, solicitante, CID e prestador, não são persistidos nem mantidos no registro local. A idade é calculada a partir do nascimento apenas para exibição.

### Pacientes

Mostra os registros iniciais definidos em `frontend/src/components/data.ts`. Permite filtrar por texto (nome ou documento), clínica e período de internação; apresenta uma soma local de custos e exporta as linhas filtradas para `sih.csv`. A edição do nome e a exclusão afetam somente o estado em memória. A tela não usa as rotas de pacientes nem internações.

### Opções

Permite adicionar, editar, excluir e filtrar listas locais de municípios e CIDs. Essas mudanças não são gravadas no banco e desaparecem ao recarregar a aplicação. Embora a tela informe que a edição atualiza internações, não há essa atualização implementada. O botão “Sair” também não está ligado a um fluxo de autenticação.

## API

A API Fastify escuta apenas em `127.0.0.1:3001`. No desenvolvimento, o Vite escuta na porta `8443` por padrão e encaminha `/api` para a API. A porta do Vite pode ser alterada por `PORT`; a porta da API está definida em `backend/server/api.ts`.

`GET /health` é público e confirma somente que o processo HTTP responde; não verifica a conexão com PostgreSQL. As demais rotas `/api` exigem:

```http
Authorization: Bearer <API_BEARER_TOKEN>
```

O token é lido no servidor, deve ter pelo menos 32 bytes e não deve ser enviado ao frontend. A API aceita listagem paginada, com tamanho de página padrão 25 e máximo 100. As rotas de coleção retornam `data` e metadados de paginação.

| Recurso | Rotas disponíveis |
| --- | --- |
| Pacientes | `GET /api/patients`, `GET /api/patients/:id`, `POST /api/patients`, `PATCH /api/patients/:id`, `DELETE /api/patients/:id` |
| Clínicas | `GET /api/clinics`, `GET /api/clinics/:id`, `POST /api/clinics`, `PATCH /api/clinics/:id`, `DELETE /api/clinics/:id` |
| Internações | `GET /api/admissions`, `GET /api/admissions/:id`, `POST /api/admissions`, `PATCH /api/admissions/:id` |

As listagens aceitam paginação e busca sem distinção entre maiúsculas e minúsculas. O tamanho da página vai de 1 a 100; o padrão é 25. O termo de busca tem limite de 120 caracteres. Pacientes são pesquisados por nome, CPF/CNS e município; clínicas, por nome; internações, por status, paciente, clínica e nome ou CPF/CNS do paciente. Exclusões de pacientes ou clínicas com internações vinculadas são rejeitadas. A API não oferece exclusão de internação. Erros de entrada retornam HTTP 400, falta de autenticação retorna 401, registros ausentes retornam 404, conflitos de unicidade ou exclusão retornam 409 e falhas não tratadas retornam 500.

Consulte [API de pacientes e demais recursos](api-pacientes.md) para parâmetros, formatos, validações e exemplos completos.

## Banco de dados

O schema está em `backend/prisma/schema.prisma`. As migrações ficam em `backend/prisma/migrations/`, e o cliente gerado em `backend/generated/prisma/`.

| Tabela | Campos principais | Regras |
| --- | --- | --- |
| `Pacientes` | `id`, `nome`, `cpf_cns`, `municipio` | `cpf_cns` é único. |
| `Clinicas` | `id`, `nome` | `nome` é único. |
| `Internacoes` | `id`, `paciente_id`, `clinica_id`, `data_internacao`, `data_alta`, `tipo_alta`, `status` | Relaciona paciente e clínica; status é `Internado` ou `Alta`. |

Um paciente pode ter várias internações; uma clínica pode estar vinculada a várias internações. As relações têm restrição de exclusão: o PostgreSQL não permite apagar paciente ou clínica ainda referenciados. Há índices para paciente, clínica, data de internação e status.

As datas são armazenadas como `DATE`. Na API, são recebidas como `AAAA-MM-DD`. O status `Alta` exige `data_alta`; o status `Internado` não aceita essa data. A alta não pode anteceder a internação.

## Configuração e execução local

### Pré-requisitos

1. Instale as versões de Node.js e pnpm declaradas em `.mise.toml`.
2. Instale/inicie PostgreSQL e crie uma base local. O projeto não inclui um script ou contêiner para provisionar o servidor ou a base.
3. Instale as dependências e crie o arquivo de ambiente:

```powershell
pnpm install
Copy-Item .env.example .env
```

Configure `DATABASE_URL` no `.env` para apontar à base local. O arquivo `.env.example` contém apenas essa variável; a API também exige `API_BEARER_TOKEN`. Gere um valor aleatório localmente, por exemplo:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Adicione o resultado a `API_BEARER_TOKEN` no `.env`. Não coloque valores em variáveis `VITE_*`, não compartilhe o `.env` e não o inclua no controle de versão. O `.gitignore` exclui arquivos `.env` e permite `.env.example`.

### Preparar o banco

Execute na raiz do projeto:

```powershell
pnpm db:generate
pnpm db:migrate
```

Esses comandos geram o Prisma Client e aplicam/criam migrações de desenvolvimento. Eles não iniciam nem provisionam PostgreSQL.

### Importar registros

Confira a seção [Importação do CSV](#importação-do-csv) antes de executar:

```powershell
pnpm db:seed
```

### Iniciar os servidores

Em dois terminais, ambos na raiz do projeto:

```powershell
pnpm dev:api
```

```powershell
pnpm dev
```

A API fica em `http://127.0.0.1:3001`. O Vite fica em `http://localhost:8443`, a menos que `PORT` esteja definido. A interface funciona sem API porque usa seu próprio estado local; para testar os endpoints, use um cliente HTTP com o Bearer.

## Importação do CSV

O seed em `backend/prisma/seed.ts` espera o arquivo local `backend/data/dados_internacao.csv`, codificado em UTF-8. Arquivos CSV nesse diretório são ignorados pelo Git e precisam ser obtidos separadamente. O separador é ponto e vírgula e a primeira linha precisa corresponder exatamente a:

```text
Nome;CPF/CNS;Município;Clínica;Data Internação;Data Alta;Tipo Alta;Status
```

Cada registro deve ter oito colunas. Datas devem usar `DD/MM/AAAA`; o parser valida datas reais e remove um eventual BOM UTF-8. Campos obrigatórios incluem nome, CPF/CNS, município, clínica, data de internação e status. Os status aceitos são `Internado` e `Alta`. `Alta` exige data de alta; `Internado` não pode ter uma; a alta não pode ser anterior à internação.

O script processa uma linha por vez e abre uma transação por registro. Em caso de erro, informa o número da linha, continua processando as demais e encerra com erro se houver falhas. As linhas importadas com sucesso antes ou depois de uma falha permanecem gravadas; não há rollback do arquivo inteiro.

**O seed não é idempotente para internações.** Pacientes são localizados por CPF/CNS e clínicas por nome, mas cada linha bem-sucedida cria uma nova internação. Executar novamente o seed sobre o mesmo CSV pode duplicar internações e atualizar nome/município de pacientes existentes. Use somente uma base de desenvolvimento autorizada, proteja o CSV e faça backup antes de operações de importação.

O parser divide o arquivo em linhas físicas; não use campos com quebras de linha embutidas, mesmo entre aspas.

## Testes e build

Com PostgreSQL e API local ativos e `API_BEARER_TOKEN` configurado no `.env`, execute:

```powershell
node --test --test-reporter=tap backend/tests/api-read.test.mjs
```

A suíte verifica somente leitura: rejeição de credenciais ausentes/inválidas, paginação, consultas por ID, relacionamentos de internações, filtro por status e busca sem resultados. Ela envia requisições HTTP GET e evita imprimir respostas pessoais. Os testes não são um script de teste isolado com banco falso; consultam a API local configurada.

Para criar a build do frontend:

```powershell
pnpm run build
```

Os arquivos da build ficam em `frontend/public/dist/`, incluindo os assets copiados de `frontend/public/`.

O projeto não declara um comando de testes no `package.json`; use o comando `node --test` acima.

## Segurança e limites

O cadastro e a identidade dos usuários pertencem ao sistema hospedeiro. Este módulo não mantém tabelas locais de usuários ou sessões. A integração da autenticação com o hospedeiro fica para uma etapa futura; até lá, a API continua usando seu token Bearer compartilhado.

- A API usa um único token Bearer compartilhado. Não há login individual, perfis, autorização por usuário ou auditoria.
- A API escuta em loopback, mas o servidor Vite de desenvolvimento usa `0.0.0.0` por padrão. Não exponha os servidores de desenvolvimento a redes não confiáveis.
- Não incorpore `API_BEARER_TOKEN` no bundle do navegador ou em variáveis `VITE_*`.
- O repositório não configura HTTPS, gestão de segredos, backups, retenção, auditoria, monitoramento ou implantação de produção.
- O sistema contém campos para dados pessoais e de saúde. Restrinja acesso ao banco, ao CSV e às cópias locais; não use dados reais fora de um ambiente autorizado.
- A interface não é um cliente do banco hoje. Cadastros, edições e exclusões nas telas não alteram registros da API nem do PostgreSQL.

Esses controles não são suficientes para disponibilizar dados de saúde em produção. Isso exige autenticação individual, autorização por perfil, HTTPS, auditoria, políticas de acesso e retenção, backups e revisão técnica e organizacional apropriada.

## Solução de problemas

| Sintoma | Causa provável e ação |
| --- | --- |
| API não inicia e informa variável ausente | Verifique se `DATABASE_URL` está no `.env`; a API também exige `API_BEARER_TOKEN` com pelo menos 32 bytes. Não compartilhe o conteúdo do arquivo. |
| API retorna `401 UNAUTHORIZED` | O cabeçalho Bearer está ausente ou não corresponde ao token configurado no processo da API. Confira se os dois terminais carregam o mesmo `.env`, sem imprimir o valor. |
| API não conecta ao banco | Confirme que PostgreSQL está ativo, que a base existe e que `DATABASE_URL` aponta para ela. |
| Porta do Vite ocupada | O Vite usa `PORT` ou, por padrão, `8443`, com porta estrita. Libere a porta ou configure outra `PORT`. |
| API não inicia na porta configurada | A API usa a porta `3001` fixa em `backend/server/api.ts`; verifique se ela já está ocupada. |
| Seed encerra com falhas | Confira cabeçalho, separador, quantidade de colunas, campos obrigatórios, datas e status. O processo pode ter gravado outras linhas válidas antes de falhar. |
| A interface não mostra os registros importados | Isso é esperado no estado atual: a UI usa dados próprios em memória e não busca o PostgreSQL. |

## Mapa do código

| Caminho | Responsabilidade |
| --- | --- |
| `frontend/src/App.tsx` | Navegação e estado local da interface. |
| `frontend/src/components/` | Telas de painel, cadastro, pacientes e opções; dados e componentes visuais reutilizáveis. |
| `frontend/index.html` | Entrada HTML do Vite. |
| `frontend/vite.config.ts` | Configuração do Vite, plugins, aliases, proxy e build. |
| `frontend/public/` | Assets estáticos da interface. |
| `frontend/public/dist/` | Saída gerada do build; não contém a fonte dos assets. |
| `backend/server/api.ts` | Servidor Fastify, autenticação, validação e rotas HTTP. |
| `backend/prisma/schema.prisma` | Modelos e relações clínicas locais; não inclui usuários ou sessões. |
| `backend/prisma.config.ts` | Caminhos de schema, migrações e seed; carrega `DATABASE_URL`. |
| `backend/prisma/migrations/` | Histórico de migrações do banco. |
| `backend/prisma/seed.ts` | Parser e importador do CSV. |
| `backend/data/dados_internacao.csv` | Fonte local ignorada pelo Git; pode conter dados pessoais e não deve ser publicada sem autorização. |
| `backend/generated/prisma/` | Cliente Prisma gerado. |
| `backend/tests/api-read.test.mjs` | Testes de integração somente leitura da API. |
| `docs/api-pacientes.md` | Referência detalhada das rotas e da autenticação. |
| `docs/AGENTS.md` | Instruções de desenvolvimento para agentes. |
| `docs/specs/` | Especificações e registros do fluxo TLC. |
