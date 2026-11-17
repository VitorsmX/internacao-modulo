# API de pacientes

A API fornece operações autenticadas para pacientes no PostgreSQL. Ela escuta
somente em `127.0.0.1:3001`; o Vite encaminha `/api` para ela durante o
desenvolvimento.

## Configuração local

Adicione `API_BEARER_TOKEN` ao `.env` na raiz. Gere um token aleatório no
PowerShell com:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

O token deve ter pelo menos 32 bytes. Não o coloque em variáveis `VITE_*`, no
código do frontend ou em controle de versão. A API usa também `DATABASE_URL` do
mesmo `.env`.

Adicione a linha `API_BEARER_TOKEN="<token-gerado>"` ao `.env`. Para carregar o
token no terminal que fará chamadas à API, sem imprimi-lo:

```powershell
$tokenLine = Get-Content .env | Where-Object { $_ -match '^API_BEARER_TOKEN=' } | Select-Object -First 1
$env:API_BEARER_TOKEN = ($tokenLine -replace '^API_BEARER_TOKEN=', '').Trim().Trim('"')
```

Inicie o servidor da API e o Vite em terminais separados:

```powershell
pnpm dev:api
pnpm dev
```

## Autenticação e endpoints

Envie `Authorization: Bearer <API_BEARER_TOKEN>` em todas as rotas `/api`.
`GET /health` é público e retorna apenas o estado do processo.

- `GET /api/patients?page=1&pageSize=25&search=termo` — lista pacientes com
  paginação e busca por nome, CPF/CNS ou município.
- `GET /api/patients/:id` — consulta um paciente.
- `POST /api/patients` — cria paciente; corpo: `nome`, `cpf_cns`, `municipio`.
- `PATCH /api/patients/:id` — atualiza um ou mais desses campos.
- `DELETE /api/patients/:id` — exclui somente se não houver internações
  vinculadas; caso contrário retorna `409`.

Ao enviar `cpf_cns` no `PATCH`, a API valida os dígitos verificadores de CPF
ou CNS, aceita CPF com pontuação convencional ou CNS com espaços e salva
apenas dígitos. Um identificador inválido retorna `400 INVALID_CPF_CNS`;
um número já pertencente a outro paciente, mesmo com pontuação diferente,
retorna `409 DUPLICATE_CPF_CNS`. A edição pela tela envia os três campos e
exige corrigir identificadores antigos inválidos antes de salvar.
Se o `PATCH` não incluir `cpf_cns`, a API valida o identificador já salvo e
rejeita a atualização caso ele seja inválido.

Essa verificação de duplicidade ocorre apenas na atualização. Outros fluxos de
cadastro e gravações simultâneas não estão protegidos contra identificadores
equivalentes com formatação diferente.

### Clínicas

- `GET /api/clinics?page=1&pageSize=25&search=termo` — lista clínicas e a
  quantidade de internações vinculadas.
- `GET /api/clinics/:id` — consulta uma clínica.
- `POST /api/clinics` — cria clínica; corpo: `nome`.
- `PATCH /api/clinics/:id` — atualiza `nome`.
- `DELETE /api/clinics/:id` — exclui somente se não houver internações
  vinculadas; caso contrário retorna `409`.

### Internações

- `GET /api/admissions?page=1&pageSize=25` — lista internações com paciente e
  clínica. Aceita filtros `status`, `paciente_id`, `clinica_id` e `search`
  (nome ou CPF/CNS do paciente).
- `GET /api/admissions/:id` — consulta uma internação com paciente e clínica.
- `GET /api/admissions/daily` — retorna contagens de internações por clínica e
  data de internação, sem dados de pacientes. Exige `data_internacao_gte` e
  `data_internacao_lte` em AAAA-MM-DD, com até 366 dias inclusivos; aceita
  `clinica_id` opcional.
- `POST /api/admissions` — registra internação. Campos obrigatórios:
  `paciente_id`, `clinica_id`, `data_internacao` (AAAA-MM-DD) e `status`.
  `data_alta` e `tipo_alta` são opcionais conforme o status.
- `PATCH /api/admissions/:id` — atualiza parcialmente os mesmos campos e
  valida as datas e o status em conjunto.

Na lista de pacientes, a ação **Internação** edita a clínica, a data de
internação, o status e a data e o tipo de alta da internação selecionada.
Para `Alta`, a data de alta é obrigatória e não pode ser anterior à data de
internação; o tipo é opcional e tem limite de 100 caracteres. Ao retornar para
`Internado`, a tela envia `null` para a data e o tipo de alta. Depois de salvar,
a lista é recarregada com a página e os filtros ativos.

Não há detecção de conflitos entre edições simultâneas: a última gravação
bem-sucedida pode sobrescrever alterações anteriores.

O painel apresenta os gráficos diários usando essa consulta. Sem datas
selecionadas, os gráficos abrangem hoje e os 29 dias anteriores. Com apenas
uma data, usam uma janela inclusiva de 30 dias a partir dela. Dias sem
internações aparecem como zero. Períodos superiores a 366 dias exigem uma
seleção menor para os gráficos, sem alterar os filtros do resumo ou do CSV.

Não há exclusão de internação pela API, para evitar apagar registros clínicos
sem uma política de auditoria e retenção.

Exemplo de chamada a partir do PowerShell:

```powershell
$headers = @{ Authorization = "Bearer $env:API_BEARER_TOKEN" }
Invoke-RestMethod -Uri "http://localhost:8443/api/patients?page=1&pageSize=25" -Headers $headers
```

Para chamadas diretas, use `http://localhost:3001` em vez de `8443`.

## Testes de leitura

Os testes fazem somente requisições GET à API local e não imprimem nomes,
CPF/CNS ou registros clínicos. Eles usam `API_BEARER_TOKEN` do `.env`; não
passe o segredo como argumento nem o copie para o frontend.

Em um terminal, inicie a API:

```powershell
pnpm dev:api
```

Em outro terminal, na raiz do projeto, execute:

```powershell
node --test --test-reporter=tap backend/tests/api-read.test.mjs
```

Os testes consultam o PostgreSQL configurado para a API. Eles não criam,
atualizam ou removem registros.

## Limites de segurança

Este token compartilhado é destinado somente a desenvolvimento local e
integrações controladas. Não é uma autenticação de usuários: não há identidade,
perfis ou auditoria por pessoa. Não exponha a porta em rede nem incorpore o
token no navegador. Antes de disponibilizar dados de saúde a usuários, implemente
autenticação por usuário, autorização por perfil, HTTPS e auditoria.
