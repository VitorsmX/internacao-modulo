# API de internações, pacientes e clínicas

A API Fastify local escuta em `127.0.0.1:3001`. O frontend usa `/api` na mesma origem. Chamadas de serviço usam `Authorization: Bearer <token>`. Com o acesso local habilitado, o navegador usa o cookie de sessão e o proxy remove o cabeçalho Authorization. As respostas da API têm `Cache-Control: no-store`.

## Sessão e perfis

| Método e rota | Uso |
| --- | --- |
| `GET /health` | Sondagem pública do processo HTTP. |
| `GET /api/auth/session` | Informa a sessão atual e se o navegador deve pedir login. |
| `POST /api/auth/login` | Recebe `name` e `password` no modo local. Retorna o usuário autenticado e define o cookie. |
| `POST /api/auth/logout` | Invalida a sessão local e retira o cookie. |
| `GET /api/options` | Retorna os valores de município, CID e prestador presentes na base. |

O perfil consulta lê dados com documento mascarado e exporta relatórios agregados. O operador também grava pacientes e internações e exporta a lista com documento mascarado. A administração de clínicas e as exclusões exigem o perfil administrador. As gravações e exportações têm registro de autoria na tabela de auditoria. [Guia de acesso](sistema.md#acesso)

## Listagens e relatórios

| Rota | Filtros e retorno |
| --- | --- |
| `GET /api/patients` | Busca por nome, CPF/CNS ou município. |
| `GET /api/clinics` | Busca por nome. |
| `GET /api/admissions` | Busca por nome ou documento e filtros de clínica, paciente, prestador, status, período e `custo_pendente`. |
| `GET /api/admissions/patients` | Uma internação por paciente e total do recorte. Use `ultima=recorte` para selecionar a internação mais recente dentro do filtro. O padrão `global` mantém a seleção da internação mais recente geral entre os pacientes qualificados. |
| `GET /api/admissions/summary` | Retorna contagens, permanência média, taxa de óbito, cobertura e valores de AIH. Filtra por clínica, prestador e período. `formato=csv` exporta o mesmo recorte. |
| `GET /api/admissions/daily` | Conta internações por clínica e dia. Exige datas de início e fim, com até 366 dias. Aceita clínica e prestador. |
| `GET /api/admissions/export` | CSV com os filtros de `GET /api/admissions`. Exporta até 50 mil registros de um recorte e usa CPF/CNS mascarado. |

As listagens paginadas retornam `data` e `pagination`, com `page`, `pageSize`, `total` e `totalPages`. A página padrão é 1, com 25 registros. O limite é de 100 por página. A busca tem até 120 caracteres. O período usa `data_internacao_gte` e `data_internacao_lte`, em formato `AAAA-MM-DD`. O filtro `prestador` é exato. O resumo considera todas as internações que correspondem ao recorte. Custo nulo fica pendente e o valor `"0.00"` conta como informado.

## Cadastro, edição e exclusão

| Recurso | Rotas |
| --- | --- |
| Pacientes | `GET /api/patients/:id`, `POST /api/patients`, `PATCH /api/patients/:id`, `DELETE /api/patients/:id`. |
| Identificação de paciente | `POST /api/patients/identify` recebe `cpf_cns` e retorna ID, nome e município do cadastro correspondente. |
| Clínicas | `GET /api/clinics/:id`, `POST /api/clinics`, `PATCH /api/clinics/:id`, `DELETE /api/clinics/:id`. |
| Internações | `GET /api/admissions/:id`, `POST /api/admissions`, `PATCH /api/admissions/:id`, `DELETE /api/admissions/:id`. |
| Cadastro conjunto | `POST /api/admissions/register` recebe `paciente` e `internacao`. Responde 409 com `PATIENT_EXISTS` e o paciente correspondente quando já há cadastro. |

O cadastro conjunto exige nome, CPF/CNS, município, nascimento e gênero em `paciente`. A internação exige clínica, data de internação, status, solicitante, meio, prestador, caráter e CID. O cadastro para paciente existente recebe o ID em `paciente_id`. O valor `custo_aih` é uma string decimal não negativa com até duas casas ou `null`. O status Alta exige data de alta na data de internação ou posterior. Internado exige data de alta ausente. As relações do banco impedem excluir pacientes e clínicas com internações.

Erros de entrada retornam 400, com `fields` em erros de validação do corpo. A API usa 401 para falta de credencial, 403 para falta de permissão e 404 para registro ausente. Conflitos de cadastro, exclusão e alterações concorrentes retornam 409.
