# Guia do sistema

## Operação

- **Painel de custos** mostra quantidade de internações, AIH total e média, cobertura, permanência média, série diária e recorte por município e clínica. O período usa a data de internação. Os cartões e o CSV financeiro usam os mesmos filtros. A série diária acompanha o recorte quando ele tem até 366 dias.
- **Internações** lista episódios de internação, inclusive os de um mesmo paciente. Permite filtrar por período, clínica, prestador, status, busca e custo pendente. O histórico do paciente reúne seus episódios. A exportação usa o recorte atual e mascara o documento.
- **Cadastro** permite a busca exata de paciente pelo documento, o vínculo com um cadastro anterior e a criação conjunta de paciente e internação. O valor da AIH usa reais e pode ficar pendente. Altas exigem data de alta na data da internação ou posterior.
- **Opções** mostra as clínicas do PostgreSQL e as referências de municípios, CIDs e prestadores encontradas nos registros. O perfil administrador pode cadastrar clínicas.

## Valores de AIH

O campo `custo_aih` guarda um valor informado em decimal com duas casas. Um custo ausente permanece nulo e não entra no total ou na média. O valor explícito de zero entra na cobertura e no denominador da média. As somas usam centavos exatos. O município do episódio fica registrado na internação e permanece estável quando o cadastro do paciente é corrigido.

Para o legado importado, a origem é o CSV e o dump PostgreSQL. Como ambos carecem de valores de AIH e de insumos tarifários, todas as internações começam com custo pendente. O sistema permite completar esses valores e acompanhar a cobertura. O cálculo de tarifa por tabela, diária ou procedimento depende das regras e da fonte que o faturamento adotar.

## Banco de dados e serviço

O frontend React usa o cliente de mesma origem em `frontend/src/lib/api.ts`. O proxy do Vite encaminha `/api` a Fastify. A API usa Prisma com o adaptador PostgreSQL. A saúde do processo está em `GET /health`. O acesso a uma rota de dados também verifica a conexão de fato com o banco.

O schema está em `backend/prisma/schema.prisma`. As relações impedem a exclusão de pacientes e clínicas com internações. O banco verifica datas e custos em novas gravações. O município histórico e a chave de origem do importador pertencem à internação. A tabela `Auditoria` guarda ator, ação, recurso, registro e instante para gravações e exportações realizadas pela API.

Na raiz do projeto, use `pnpm db:generate` e `pnpm exec prisma migrate deploy --config backend/prisma.config.ts` para o schema e o cliente. A API inicia com `pnpm dev:api`. O frontend inicia com `pnpm dev` ou com `pnpm run build` seguido de `pnpm run preview --host 127.0.0.1`.

## Acesso

O cadastro e a identidade dos usuários na implantação pertencem ao sistema hospedeiro. O módulo não mantém tabelas locais de usuários ou sessões. A integração da autenticação com o hospedeiro fica para uma etapa futura, pois depende de seu contrato de identidade e permissões. A API usa um token Bearer de pelo menos 32 bytes para chamadas de serviço.

Para operar localmente, configure em `.env` o caminho `LOCAL_AUTH_FILE` de um arquivo JSON de acesso. Cada item tem `name`, `role` e `passwordHash`. O hash usa um salt aleatório de 16 bytes e um resultado de scrypt de 64 bytes, ambos em hexadecimal separados por dois-pontos. O arquivo e as credenciais devem permanecer na máquina e fora do Git. O ambiente local preparado para o legado usa `.env.local-auth.json` e as senhas iniciais ficam em `.env.acesso-local`.

| Perfil | Permissões no navegador |
| --- | --- |
| Consulta | Ver o painel, exportar o resumo financeiro agregado e consultar os registros com documento mascarado. |
| Operador | Permissões de consulta, cadastro e edição de pacientes e internações, e exportação identificável com CPF/CNS mascarado. |
| Administrador | Permissões de operador e administração de clínicas. A API também permite exclusões administrativas e registra autoria. |

O login usa um cookie HttpOnly e SameSite Strict. A sessão local expira em oito horas ou ao reiniciar a API. `LOCAL_AUTH_ORIGIN` define a origem exata das operações autenticadas pelo navegador e deve corresponder ao endereço aberto. O valor padrão é `http://127.0.0.1:8443`. As respostas da API usam `Cache-Control: no-store`. A exportação neutraliza texto interpretável como fórmula por planilhas.

## Importação do legado

O script `backend/prisma/seed.ts` aceita `--csv` e `--sql`. Sem parâmetros, lê `backend/data/dados_internacao.csv`. O CSV de origem usa UTF-8, delimitador ponto e vírgula e os campos Nome, CPF/CNS, Município, Clínica, Data Internação, Data Alta, Tipo Alta e Status. As datas são registradas como datas civis.

Quando há SQL, o script lê exclusivamente os blocos COPY das tabelas clínicas como texto e compara os episódios ao CSV. O cadastro atual do paciente provém do SQL. O município da internação provém do CSV. Os cadastros sem internação ficam fora do recorte importado. Os comandos do dump não entram na execução.

A carga conclui em uma transação. A chave de origem evita inserir novamente os mesmos episódios quando se reaplicam os mesmos arquivos, inclusive quando um paciente tem mais de uma internação na mesma data. O processo preserva identificadores do legado como registrados. Novos documentos e correções passam pela validação de CPF/CNS. Quando o documento legado diverge do formato atual, busque pelo valor registrado ou use o histórico do paciente para vincular uma nova internação.

No ambiente da implementação, `internacao_legado_local` recebeu 456 internações de 442 pacientes e três clínicas. A base de demonstração `internacao_dev` fica disponível para testes separados.

## Verificação

Use `pnpm run build`, `pnpm exec tsc --noEmit` e `node --import tsx --test backend/tests/*.test.mjs frontend/tests/*.test.mjs`. A suíte HTTP usa a `DATABASE_URL` e o `API_BEARER_TOKEN` locais. Execute os testes de escrita em uma base de demonstração. [Referência da API](api-pacientes.md)
