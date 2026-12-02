# Instruções para o Codex — Integração CNES no ERP Municipal

## 0. Missão

Implemente no repositório **`VitorsmX/helpdesk-ti`** uma integração profissional, segura, idempotente e extensível com o **CNES — Cadastro Nacional de Estabelecimentos de Saúde**, limitada nesta primeira versão ao seguinte caso de uso:

> Na tela **“Unidades e locais”** do módulo de gestão de suporte técnico / Service Desk, um usuário autorizado deve poder buscar os estabelecimentos de saúde ativos de um município no CNES, visualizar uma prévia dos dados encontrados, selecionar o que deseja importar e somente depois confirmar a sincronização para popular a estrutura organizacional do ERP.

A integração deve aproveitar a arquitetura atual do ERP. **Não criar um cadastro paralelo de “unidades CNES”** se os estabelecimentos podem ser representados pelo aggregate existente `OrganizationUnit` com `type = "FACILITY"`.

Esta tarefa é a primeira integração governamental do ERP e deve deixar uma base arquitetural que possa futuramente receber outras fontes externas, sem acoplar o domínio `organization` ao formato bruto da API do SUS.

---

# 1. Contexto real do repositório

Antes de escrever código, inspecione o estado atual do repositório e confirme os caminhos, contratos, padrões de handlers, rotas, autorização, Prisma, auditoria, testes e UI.

Arquivos já identificados como relevantes:

```text
modules/organization/src/organization-unit.ts
modules/organization/src/application/handlers/manage-organization-unit.ts
modules/organization/src/application/ports/organization-unit-repository.ts

apps/api/src/organization/prisma-organization-unit.repository.ts

packages/contracts/src/organization/v1.ts
packages/database/prisma/schema.prisma

apps/web/src/service-desk/organization-administration-panel.tsx
apps/web/src/service-desk/admin-control-plane-client.ts
apps/web/src/service-desk/organization-tree.tsx
apps/web/src/service-desk/organization-form-options.tsx

apps/web/tests/organization-administration-ui.test.ts
```

O domínio atual já contém:

```ts
type OrganizationUnitType =
  | "MUNICIPALITY"
  | "SECRETARIAT"
  | "DEPARTMENT"
  | "ORGANIZATIONAL_UNIT"
  | "SECTOR"
  | "FACILITY"
  | "ROOM"
  | "TEAM"
  | "OTHER";
```

O `OrganizationUnit` já possui:

```text
tenantId
parentId
type
code
name
ontIpAddress
localAdministratorUserId
active
position
version
createdAt
updatedAt
```

No banco, `organization_units` também possui:

```prisma
metadata Json @default("{}") @db.JsonB
```

Porém, o aggregate/contract atual não expõe `metadata`.

A tela existente já possui a seção:

```text
Hierarquia municipal
Unidades e locais
```

e já usa React Query, contratos `@erp/contracts`, permissões e a estrutura de árvore existente.

**Preserve esses padrões.**

---

# 2. Fonte oficial a utilizar

Para esta necessidade NÃO integrar com RNDS, prontuário, CNS de paciente ou dados clínicos.

Estamos consumindo somente **dados cadastrais públicos de estabelecimentos de saúde**.

A fonte preferencial deve ser a API oficial de Dados Abertos do Ministério da Saúde / DEMAS:

```text
Base URL:
https://apidadosabertos.saude.gov.br
```

Endpoint:

```http
GET /cnes/estabelecimentos
```

Endpoint individual:

```http
GET /cnes/estabelecimentos/{codigo_cnes}
```

Tipos de unidade:

```http
GET /cnes/tipounidades
GET /cnes/tipounidades/{codigo_tipo_unidade}
```

Documentação oficial:

```text
https://apidadosabertos.saude.gov.br/
https://apidadosabertos.saude.gov.br/static/swagger.json
https://dadosabertos.saude.gov.br/dataset/cnes-cadastro-nacional-de-estabelecimentos-de-saude
```

Na versão oficial da especificação consultada em 2026-08-31, `GET /cnes/estabelecimentos` possui filtros como:

```text
codigo_tipo_unidade
codigo_uf
codigo_municipio
status
data_atualizacao
limit
offset
```

O filtro:

```text
status=1
```

representa estabelecimentos ativos.

A especificação informa que:

```text
limit <= 20
```

e define `offset` como **número da página**, iniciando em zero.

Existe uma inconsistência na especificação, pois o Swagger também mostra um `default` maior que o limite declarado. Portanto:

> Use `limit=20` nesta implementação e implemente paginação de forma defensiva.

Não faça scraping de páginas HTML do CNES, não use Selenium/Playwright/Puppeteer e não dependa do layout visual do site do DATASUS.

---

# 3. Regra importante sobre o código do município

A integração deve funcionar para qualquer município/tenant.

**Não hard-code Capanema no código de produção.**

O IBGE identifica Capanema/PA como:

```text
1502202
```

Entretanto, bases CNES historicamente podem utilizar representação municipal diferente, frequentemente com seis dígitos.

Por isso:

1. verifique empiricamente e pela resposta oficial qual formato o endpoint CNES espera em `codigo_municipio`;
2. não invente transformação silenciosa;
3. mantenha o código CNES utilizado pela integração como configuração explícita quando necessário;
4. valide a configuração antes de consultar a API;
5. adicione teste para o formato aceito.

Para o seed/configuração de Capanema, documente claramente tanto:

```text
IBGE completo: 1502202
```

quanto o código efetivamente utilizado pela API CNES depois de validado.

---

# 4. Resultado funcional esperado

Na aba **“Unidades e locais”**, adicionar uma ação semelhante a:

```text
[ Sincronizar com CNES ]
```

Ela deve aparecer somente para quem já possui permissão suficiente para gerenciar unidades.

Fluxo:

```text
Usuário
  ↓
Unidades e locais
  ↓
Sincronizar com CNES
  ↓
seleciona/configura município e unidade-pai
  ↓
backend consulta API oficial
  ↓
normalização + validação
  ↓
comparação com dados locais
  ↓
PREVIEW
  ↓
usuário seleciona estabelecimentos
  ↓
CONFIRMAÇÃO
  ↓
importação transacional/idempotente
  ↓
árvore é atualizada
```

Nunca persistir automaticamente apenas porque o usuário clicou em “Sincronizar”.

A primeira chamada é obrigatoriamente uma **pré-visualização sem efeitos colaterais de escrita**.

---

# 5. UX desejada

## 5.1 Botão

Na área de ações do cabeçalho de `OrganizationAdministrationPanel`, próxima de “Nova unidade”, adicionar:

```text
Sincronizar CNES
```

Sugestão de ícone Lucide:

```text
CloudDownload
RefreshCw
DatabaseZap
```

Use o padrão visual existente.

---

## 5.2 Modal/drawer de sincronização

A interface deve ter pelo menos estas etapas:

### Etapa 1 — Configuração

Exibir:

```text
Município
Código configurado
Unidade superior onde os estabelecimentos serão inseridos
Somente estabelecimentos ativos
```

Por padrão, importar como:

```text
type = "FACILITY"
```

A unidade-pai deve ser escolhida explicitamente.

Exemplo comum:

```text
Prefeitura Municipal
└── Secretaria Municipal de Saúde
    ├── UBS ...
    ├── CAPS ...
    └── Hospital ...
```

Não assuma que todo tenant utiliza exatamente essa hierarquia.

---

## 5.3 Carregamento

Durante a consulta:

```text
Consultando estabelecimentos no CNES…
```

Mostrar skeleton/progresso coerente com o design atual.

O botão deve impedir submissão duplicada enquanto a consulta estiver em andamento.

---

## 5.4 Preview

Antes de gravar qualquer dado, mostrar tabela/lista com seleção por checkbox.

Campos úteis:

```text
Selecionar
CNES
Nome fantasia
Razão social, se disponível
Tipo do estabelecimento
Endereço resumido
Bairro
Telefone, se disponível
Situação
Última atualização da fonte, se disponível
Resultado da comparação
```

Estados de comparação:

```text
NOVO
JÁ SINCRONIZADO
ALTERADO NA FONTE
POSSÍVEL CONFLITO
INATIVO_LOCAL
```

Cores e badges devem seguir os tokens/estilos já existentes.

Mostrar um resumo:

```text
42 encontrados
31 novos
8 já sincronizados
2 alterados
1 possível conflito
```

Por padrão:

- selecionar `NOVO`;
- permitir selecionar `ALTERADO NA FONTE`;
- não selecionar automaticamente `JÁ SINCRONIZADO`;
- conflitos devem exigir decisão explícita.

---

## 5.5 Confirmação

Ao clicar em importar:

```text
Importar selecionados
```

abrir confirmação usando o padrão de confirmação já presente no projeto (`ConfirmedActionDialog` ou equivalente).

Exemplo:

```text
Você está prestes a importar 18 estabelecimentos do CNES
para “Secretaria Municipal de Saúde”.

Novos: 16
Atualizações: 2

Nenhum registro local será excluído automaticamente.
```

Botões:

```text
Cancelar
Confirmar sincronização
```

Somente após confirmar ocorre persistência.

---

## 5.6 Resultado

Após sucesso:

```text
18 estabelecimentos sincronizados.
16 criados.
2 atualizados.
0 ignorados.
```

Invalidar/refetch da query já usada pela árvore:

```ts
["service-desk", moduleInstanceId, "organization-admin"]
```

A árvore deve refletir imediatamente os novos `FACILITY`.

---

# 6. Arquitetura obrigatória

Não faça:

```text
React → API do SUS
```

Faça:

```text
React
  ↓
ERP API
  ↓
application port
  ↓
CNES adapter
  ↓
API oficial do Ministério da Saúde
```

Arquitetura conceitual:

```text
┌──────────────────────────────┐
│ Web / React                  │
│ Unidades e locais            │
└─────────────┬────────────────┘
              │
              ▼
┌──────────────────────────────┐
│ API do ERP                   │
│ auth + tenant + permissions  │
└─────────────┬────────────────┘
              │
              ▼
┌──────────────────────────────┐
│ Application Layer            │
│ PreviewCnesFacilities        │
│ ImportCnesFacilities         │
└─────────────┬────────────────┘
              │
              ▼
┌──────────────────────────────┐
│ CnesDirectoryPort            │
└─────────────┬────────────────┘
              │
              ▼
┌──────────────────────────────┐
│ DemasCnesHttpAdapter         │
│ fetch + timeout + retry      │
│ Zod + normalization          │
└─────────────┬────────────────┘
              │ HTTPS
              ▼
┌──────────────────────────────┐
│ apidadosabertos.saude.gov.br │
└──────────────────────────────┘
```

O domínio de organização **não pode importar tipos da API DEMAS/CNES**.

---

# 7. Estrutura de código sugerida

Adapte aos padrões reais encontrados no repositório.

Uma estrutura aceitável seria:

```text
modules/
└── organization/
    └── src/
        └── integrations/
            └── cnes/
                ├── cnes-directory.port.ts
                ├── cnes-facility.ts
                ├── preview-cnes-facilities.ts
                ├── import-cnes-facilities.ts
                ├── cnes-import-errors.ts
                └── index.ts

apps/
└── api/
    └── src/
        └── organization/
            └── integrations/
                └── cnes/
                    ├── demas-cnes-http-adapter.ts
                    ├── demas-cnes-schema.ts
                    └── cnes-routes.ts

packages/
└── contracts/
    └── src/
        └── organization/
            └── cnes-v1.ts
```

Se a arquitetura existente apontar para outra organização melhor, siga a arquitetura existente.

Não crie um microserviço separado para uma sincronização manual simples.

---

# 8. Modelo canônico interno

Crie um modelo interno independente da resposta bruta do DEMAS.

Exemplo conceitual:

```ts
export interface ExternalHealthFacility {
  readonly source: "CNES";
  readonly externalId: string;
  readonly cnesCode: string;

  readonly displayName: string;
  readonly legalName: string | null;

  readonly facilityTypeCode: string | null;
  readonly facilityTypeName: string | null;

  readonly municipalityCode: string | null;
  readonly ufCode: string | null;

  readonly address: Readonly<{
    street: string | null;
    number: string | null;
    district: string | null;
    postalCode: string | null;
  }>;

  readonly phone: string | null;
  readonly email: string | null;

  readonly active: boolean;

  readonly sourceUpdatedAt: Date | null;
  readonly fetchedAt: Date;
}
```

Não exponha a resposta inteira da API externa para o frontend.

Não grave campos desconhecidos sem necessidade.

---

# 9. Validação da resposta externa

A resposta do endpoint externo é **não confiável**, mesmo sendo uma API oficial.

Use `zod`.

Crie:

```text
DemasCnesFacilitySchema
DemasCnesPageSchema
```

Mas antes:

1. faça uma consulta real controlada ao endpoint;
2. inspecione o envelope verdadeiro da resposta;
3. confirme a chave que contém os estabelecimentos;
4. confirme tipos reais (`number`, `string`, `null`);
5. confirme paginação real;
6. somente então modele o schema.

Não faça cast inseguro:

```ts
const data = (await response.json()) as CnesResponse;
```

Use:

```ts
const raw: unknown = await response.json();
const parsed = DemasCnesPageSchema.parse(raw);
```

Campos externos opcionais devem ser tratados como opcionais/nullables conforme observado.

---

# 10. Cliente HTTP CNES

Implementar um adapter dedicado.

Requisitos:

```text
HTTPS apenas
timeout
AbortController
User-Agent identificável
Accept: application/json
paginação
retry limitado
backoff
tratamento de 4xx/5xx
schema validation
logs estruturados sem payload completo
```

Exemplo de configuração:

```ts
interface CnesClientConfig {
  readonly baseUrl: string;
  readonly timeoutMs: number;
  readonly pageSize: number;
  readonly userAgent: string;
}
```

Defaults sugeridos:

```text
baseUrl = https://apidadosabertos.saude.gov.br
timeout = 8s a 12s
pageSize = 20
retries = 2
```

Retry somente para erros transitórios:

```text
408
429
500
502
503
504
falha transitória de rede
```

Não repetir automaticamente:

```text
400
401
403
404
422
schema incompatível
```

Backoff pequeno com jitter.

Respeitar eventual header:

```text
Retry-After
```

Não criar loop infinito de paginação.

Defina um limite de segurança de páginas/itens.

---

# 11. Paginação defensiva

Use:

```http
GET /cnes/estabelecimentos
  ?codigo_municipio=...
  &status=1
  &limit=20
  &offset=0
```

e avance:

```text
offset=0
offset=1
offset=2
...
```

somente se o comportamento real da API confirmar que `offset` representa página, conforme Swagger.

Critérios possíveis de término:

1. página vazia;
2. quantidade retornada `< pageSize`;
3. metadata oficial indicando última página;
4. total oficial alcançado.

Nunca dependa de apenas um critério se o envelope disponibilizar informação melhor.

Adicionar proteção:

```text
MAX_PAGES
MAX_ITEMS_PER_PREVIEW
```

com valores sensatos para evitar consumo acidental do Brasil inteiro por configuração inválida.

---

# 12. Configuração do município

O tenant deve saber qual município consultar.

Antes de criar um novo mecanismo, procure no ERP por:

```text
tenant settings
module instance configuration
municipality IBGE code
UF
city
deployment configuration
```

Preferência:

1. reutilizar configuração municipal já existente;
2. se não existir, adicionar configuração explícita no local arquiteturalmente correto;
3. permitir configuração por tenant;
4. nunca hard-code Capanema na regra de negócio.

Exemplo conceitual:

```json
{
  "integrations": {
    "cnes": {
      "enabled": true,
      "municipalityCode": "..."
    }
  }
}
```

Se for mais coerente com o ERP, essa configuração pode ficar em `ModuleInstance.configuration` ou em `Tenant.settings`.

Documente a decisão.

---

# 13. Persistência da identidade externa

## Não identificar sincronização apenas por nome

Errado:

```ts
findOrganizationUnitByName(cnes.name)
```

Nomes mudam e podem repetir.

A identidade canônica externa deve ser:

```text
sourceSystem = "CNES"
externalId = codigo_cnes
```

A sincronização precisa ser idempotente.

---

# 14. Preferir referência externa dedicada

O banco atual possui `OrganizationUnit.metadata`, mas apenas JSON não fornece uma boa constraint relacional de unicidade para impedir duplicação do mesmo CNES.

Para uma integração profissional, prefira criar um modelo genérico de referência externa.

Exemplo conceitual:

```prisma
model OrganizationUnitExternalReference {
  id                 String   @id @default(uuid()) @db.Uuid
  tenantId           String   @map("tenant_id") @db.Uuid
  organizationUnitId String   @map("organization_unit_id") @db.Uuid

  sourceSystem       String   @map("source_system") @db.VarChar(40)
  externalId         String   @map("external_id") @db.VarChar(120)

  sourceUpdatedAt    DateTime? @map("source_updated_at") @db.Timestamptz(6)
  lastSyncedAt       DateTime  @map("last_synced_at") @db.Timestamptz(6)

  payloadHash        String?  @map("payload_hash") @db.VarChar(128)
  metadata           Json     @default("{}") @db.JsonB

  organizationUnit OrganizationUnit
    @relation(fields: [tenantId, organizationUnitId], references: [tenantId, id], onDelete: Restrict)

  @@unique([tenantId, sourceSystem, externalId])
  @@unique([tenantId, organizationUnitId, sourceSystem])
  @@index([tenantId, organizationUnitId])
  @@map("organization_unit_external_references")
}
```

Ajuste relações/constraints para a sintaxe e padrões Prisma reais do projeto.

A constraint:

```text
(tenantId, sourceSystem, externalId)
```

é obrigatória ou equivalente.

Isso impede:

```text
CNES 1234567
```

de criar múltiplas unidades no mesmo tenant em sincronizações repetidas.

---

# 15. Uso de `metadata`

Pode ser usado para metadados auxiliares, mas não como única identidade externa.

Exemplo de metadata da referência externa:

```json
{
  "facilityTypeCode": "...",
  "facilityTypeName": "...",
  "address": {
    "street": "...",
    "number": "...",
    "district": "...",
    "postalCode": "..."
  },
  "phone": "...",
  "email": "...",
  "source": {
    "provider": "DEMAS",
    "dataset": "CNES"
  }
}
```

Não armazene o JSON bruto inteiro só “por precaução”.

Armazene somente campos úteis.

---

# 16. Mapping para `OrganizationUnit`

Ao criar estabelecimento novo:

```text
tenantId = tenant atual
parentId = unidade-pai selecionada
type = FACILITY
active = true
name = nome fantasia preferencial
```

Fallback de nome:

```text
nome_fantasia
→ nome_razao_social
→ "Estabelecimento CNES {codigo}"
```

Para `code`, use um identificador determinístico e legível que respeite a constraint local.

Sugestão:

```text
cnes-{codigo_cnes}
```

Exemplo:

```text
cnes-1234567
```

Não use UUID ou nome como identidade CNES.

A referência externa permanece a fonte de verdade para idempotência.

---

# 17. Não misturar origem externa com campos locais

Alguns campos do `OrganizationUnit` são locais, por exemplo:

```text
ontIpAddress
localAdministratorUserId
position
parentId
```

Uma sincronização CNES **não pode sobrescrever automaticamente** esses campos.

CNES é fonte de:

```text
identidade do estabelecimento
nome cadastral
tipo CNES
endereço
contatos públicos
status/atualização da fonte
```

ERP é fonte de:

```text
hierarquia operacional
IP da ONT
administrador local
ordenação visual
configurações de suporte
```

Essa distinção deve ficar explícita no código.

---

# 18. Política de atualização

Para unidade já vinculada ao CNES:

Pode atualizar automaticamente, após confirmação:

```text
nome
metadados externos
sourceUpdatedAt
lastSyncedAt
payloadHash
```

Mas:

```text
parentId
ontIpAddress
localAdministratorUserId
position
```

não devem ser modificados pela integração.

Se houver dúvida sobre o nome:

- mostre o diff no preview;
- só aplique a mudança depois da confirmação.

---

# 19. Não excluir automaticamente

Se um estabelecimento que já foi importado não aparecer em uma nova consulta:

**não excluir e não desativar automaticamente nesta versão.**

Motivos:

```text
API pode estar instável
filtro pode estar diferente
cadastro CNES pode ter atraso
unidade local pode continuar necessária operacionalmente
```

No máximo, sinalizar futuramente:

```text
“não encontrado na última sincronização”
```

Mas não implementar deleção automática agora.

---

# 20. Preview e classificação

Crie um serviço/handler de preview sem escrita.

Exemplo:

```ts
class PreviewCnesFacilitiesHandler {
  async execute(context, input): Promise<CnesImportPreviewV1>
}
```

Para cada estabelecimento, comparar com:

```text
OrganizationUnitExternalReference
OrganizationUnit
```

Classificar.

## NEW

CNES não possui referência externa no tenant.

## SYNCED

Existe referência e o hash/campos relevantes são iguais.

## CHANGED

Existe referência, mas campos de origem mudaram.

## POSSIBLE_CONFLICT

Não existe referência CNES, porém há forte candidato local na mesma unidade-pai.

Para conflito, use heurística conservadora:

```text
nome normalizado exato
OU
outro identificador forte disponível
```

Nunca vincular automaticamente apenas por similaridade fuzzy.

## LOCAL_INACTIVE

Existe referência, mas `OrganizationUnit.active = false`.

Não reativar automaticamente.

---

# 21. Contratos

Crie contratos Zod versionados em `@erp/contracts`.

Sugestão conceitual:

```ts
CnesFacilityPreviewItemSchemaV1
CnesFacilitiesPreviewSchemaV1
PreviewCnesFacilitiesInputSchemaV1
ImportCnesFacilitiesInputSchemaV1
CnesImportResultSchemaV1
```

Exemplo de item:

```ts
{
  contractVersion: "v1",
  cnesCode: "1234567",
  name: "UBS ...",
  legalName: "...",
  facilityType: "...",
  address: {
    street: "...",
    number: "...",
    district: "...",
    postalCode: "..."
  },
  phone: "...",
  sourceUpdatedAt: "...",
  status: "NEW",
  localMatch: null
}
```

Não enviar dados não necessários ao frontend.

---

# 22. Endpoints internos do ERP

Use os padrões existentes de roteamento do projeto.

Se não houver convenção melhor, algo semanticamente equivalente a:

```http
POST /organization-units/integrations/cnes/preview
POST /organization-units/integrations/cnes/import
```

ou sob a rota administrativa do Service Desk existente.

Não criar endpoint público sem autenticação.

Todos devem exigir:

```text
tenant context
module context
usuário autenticado
permissão de gerenciar unidades
```

---

# 23. Autorização

Reutilize a permissão já existente:

```ts
ORGANIZATION_PERMISSION.UNITS_MANAGE
```

ou a capability equivalente real encontrada durante a inspeção.

Não invente um bypass específico para CNES.

O preview também deve exigir permissão, pois expõe uma ação administrativa do tenant.

O `parentId` selecionado precisa ser validado contra o tenant/contexto e contra o escopo autorizado do usuário.

Nunca aceite:

```text
tenantId
```

fornecido livremente pelo browser.

Use:

```ts
context.tenantId
```

---

# 24. Multi-tenancy

Todas as queries devem ser tenant-scoped.

Nunca:

```ts
findUnique({ where: { externalId } })
```

sem `tenantId`.

A referência externa deve impedir que:

```text
tenant A
```

enxergue ou modifique sincronização de:

```text
tenant B
```

Testes de isolamento são obrigatórios.

---

# 25. Importação transacional

O confirm/import deve executar persistência de forma transacional.

Objetivo:

```text
ou todas as operações selecionadas coerentes são concluídas
ou a transação falha de maneira previsível
```

Se o volume justificar chunks, preserve idempotência e reporte resultado por item.

Para o volume típico de um município, prefira simplicidade e atomicidade razoável.

Evite N+1 desnecessário.

Faça lookup em lote das referências CNES já existentes.

---

# 26. Concorrência

Dois administradores podem clicar em sincronizar simultaneamente.

A implementação deve continuar segura devido às constraints únicas.

Trate `unique constraint violation` como conflito idempotente/reconciliável, não como criação duplicada.

Se o projeto possuir mecanismo de lock/idempotency key reutilizável, considere utilizá-lo.

Não introduza Redis apenas por causa desta feature se o projeto ainda não utiliza Redis.

---

# 27. Garantia entre preview e confirmação

O usuário deve confirmar essencialmente os dados que visualizou.

Use pelo menos uma estratégia contra preview obsoleto.

Opção simples:

```text
preview retorna sourceUpdatedAt/payloadHash por CNES
confirm envia cnesCode + sourceUpdatedAt/payloadHash
backend valida antes de escrever
```

Se a fonte mudou:

```http
409 CNES_PREVIEW_STALE
```

e o frontend pede nova prévia.

Evite confiar em payload arbitrário vindo do browser como fonte da importação.

---

# 28. Hash de origem

Crie hash apenas dos campos relevantes vindos do CNES.

Exemplo:

```text
cnesCode
displayName
legalName
facilityType
address
phone
email
active
sourceUpdatedAt
```

Canonicalize JSON antes de hash.

Sugestão:

```text
SHA-256
```

Não incluir:

```text
fetchedAt
lastSyncedAt
```

senão toda sincronização parecerá alterada.

---

# 29. Observabilidade

Use logging estruturado conforme o projeto.

Eventos úteis:

```text
cnes.preview.started
cnes.preview.completed
cnes.preview.failed

cnes.import.started
cnes.import.completed
cnes.import.failed
```

Campos:

```text
tenantId
moduleInstanceId
actorId
municipalityCode
parentOrganizationUnitId
fetchedCount
selectedCount
createdCount
updatedCount
skippedCount
durationMs
externalStatusCode
```

Não logar a resposta completa da API.

Não logar headers de autenticação se futuramente existirem.

---

# 30. Auditoria

Se o projeto já possui `AuditEvent`, registrar a ação administrativa.

Exemplo conceitual:

```text
action = ORGANIZATION_CNES_IMPORT
actor
tenant
module instance
parent unit
CNES codes importados
createdCount
updatedCount
timestamp
```

Não registrar JSON bruto enorme.

---

# 31. Resiliência

Se o Ministério da Saúde estiver indisponível:

UI:

```text
Não foi possível consultar o CNES agora.
Nenhuma alteração foi realizada.
Tente novamente.
```

Backend deve distinguir:

```text
CNES_TIMEOUT
CNES_UNAVAILABLE
CNES_RATE_LIMITED
CNES_BAD_RESPONSE
CNES_SCHEMA_MISMATCH
CNES_CONFIGURATION_INVALID
```

Mapear para HTTP adequadamente.

Sugestão:

```text
400 configuração inválida
403 sem permissão
409 preview obsoleto/conflito
424/502 erro da integração externa
503 fonte temporariamente indisponível
```

Siga os padrões de erro já utilizados pelo ERP.

---

# 32. Cache

Como a sincronização é manual e municipal, não é necessário criar infraestrutura nova.

Se já houver cache reutilizável no projeto, pode armazenar preview por poucos minutos.

Caso contrário, não introduza Redis só por esta feature.

Pode existir cache em memória apenas se:

- for seguro para arquitetura atual;
- não for usado como fonte de verdade;
- falha/restart apenas provoque nova consulta.

---

# 33. Segurança

Mesmo sendo dados públicos:

- chamadas ao CNES somente no backend;
- validar base URL;
- evitar SSRF;
- não aceitar URL da API enviada pelo cliente;
- `baseUrl` vem de configuração interna;
- timeout obrigatório;
- limite de tamanho de resposta;
- limite de páginas;
- Zod em todas as fronteiras;
- permission check;
- tenant scope;
- proteção CSRF conforme arquitetura atual;
- sem interpolação de parâmetros em SQL;
- Prisma/query builder parametrizado.

Se a API passar a exigir token, implementar credencial apenas no backend e em secret manager/variável segura.

Não expor segredo no bundle web.

---

# 34. UI e acessibilidade

A UI deve manter:

```text
keyboard navigation
focus management
aria-labels
role=status
role=alert
labels associados
botões desabilitados durante operação
```

Modal de confirmação deve:

- capturar foco corretamente;
- devolver foco ao botão de origem ao fechar;
- ser utilizável por teclado.

Não adicionar CSS inline se o projeto utiliza stylesheet/tokens próprios.

---

# 35. Comportamento de seleção

Preview:

```text
[✓] selecionar todos os NOVOS
[ ] sincronizados sem mudança
[ ] conflitos
```

Permitir:

```text
selecionar todos
limpar seleção
filtrar por status
buscar por nome/CNES
```

Não precisa transformar esta versão em um sistema complexo de ETL.

---

# 36. Possível conflito com unidade local existente

Se existir:

```text
FACILITY local
mesmo parentId
nome normalizado idêntico
sem external reference CNES
```

classificar como:

```text
POSSIBLE_CONFLICT
```

Não criar automaticamente uma segunda unidade sem avisar.

Uma solução mínima aceitável no preview:

```text
Pular
Criar mesmo assim
```

Uma solução melhor, se couber no escopo:

```text
Vincular à unidade existente
Criar nova
Pular
```

Se implementar “vincular existente”, isso deve criar somente a referência externa e metadata CNES; não apagar dados locais.

---

# 37. Dados que não devem virar campos obrigatórios de `OrganizationUnit`

Evite adicionar diretamente ao aggregate genérico:

```text
cnesCode
cnesFacilityType
cnesPhone
cnesEmail
cnesLatitude
cnesLongitude
```

Esses dados pertencem à integração/proveniência externa.

O domínio municipal deve permanecer genérico.

Use a tabela de referência externa/metadata.

---

# 38. Preview sem efeitos colaterais

Testar explicitamente:

```text
POST preview
```

não pode alterar:

```text
organization_units
external references
audit de importação
position
version
```

Logs de leitura podem existir.

---

# 39. Compatibilidade com rolling deployment

O projeto já demonstra preocupação com contratos v1 aditivos e deploy gradual.

Portanto:

- mudanças em contratos existentes devem ser compatíveis;
- prefira novos contracts/endpoints CNES a mudar radicalmente `OrganizationUnitV1`;
- se adicionar campos opcionais a contratos existentes, use defaults/nullable de modo compatível;
- não faça o frontend novo quebrar ao falar temporariamente com API imediatamente anterior durante deploy.

---

# 40. Migração Prisma

Se criar `OrganizationUnitExternalReference`:

1. criar migration;
2. aplicar índices;
3. constraints tenant-aware;
4. verificar FK composta `[tenantId, organizationUnitId]`;
5. evitar `onDelete: Cascade` se isso divergir da política de retenção/auditoria do projeto;
6. gerar Prisma Client;
7. atualizar testes de bootstrap/migrations existentes.

Não editar migration já aplicada.

Criar uma nova migration.

---

# 41. Seed

Atualize somente o necessário.

Se existir configuração municipal do tenant demo/Capanema:

- adicionar a configuração CNES;
- não popular estabelecimentos automaticamente via seed;
- seed deve continuar determinístico e offline;
- testes/CI não devem depender da disponibilidade do DATASUS.

A API CNES nunca deve ser chamada durante:

```text
prisma migrate
seed de CI
unit tests
build
```

Use mocks/fakes nos testes.

---

# 42. Port para integração

Exemplo:

```ts
export interface CnesDirectoryPort {
  listActiveFacilitiesByMunicipality(
    input: Readonly<{
      municipalityCode: string;
      signal?: AbortSignal;
    }>,
  ): Promise<readonly ExternalHealthFacility[]>;

  findFacilityByCnesCode?(
    cnesCode: string,
    signal?: AbortSignal,
  ): Promise<ExternalHealthFacility | null>;
}
```

O handler depende dessa interface.

O adapter DEMAS implementa.

---

# 43. Fake para testes

Criar fake simples:

```ts
class FakeCnesDirectory implements CnesDirectoryPort {
  // fixtures determinísticas
}
```

Handlers não devem precisar de rede.

---

# 44. Testes obrigatórios — adapter

Cobrir:

```text
parsing de resposta válida
campo opcional ausente
payload inválido
paginação 1 página
paginação múltiplas páginas
última página menor que limit
timeout
429 + retry
503 + retry
400 sem retry
schema mismatch
limite máximo de páginas
AbortSignal
```

Mock HTTP; não acessar internet no teste.

---

# 45. Testes obrigatórios — application

Cobrir:

```text
preview não grava
classifica NEW
classifica SYNCED
classifica CHANGED
classifica POSSIBLE_CONFLICT
importa novos FACILITY
idempotência em segunda importação
preserva parentId existente
preserva ontIpAddress
preserva localAdministratorUserId
preserva position
atualiza somente campos permitidos
não reativa unidade local automaticamente
isolamento por tenant
sem permissão → falha
parentId de outro tenant → falha
preview stale → 409/conflito
```

---

# 46. Testes obrigatórios — persistence

Cobrir constraint:

```text
tenant A + CNES X → 1 referência
tenant A + CNES X novamente → não duplica
tenant B + CNES X → permitido
```

---

# 47. Testes obrigatórios — API

Cobrir:

```text
401 não autenticado
403 sem permissão
400 input inválido
preview 200
import 200
fonte externa indisponível
preview stale
tenant context
```

---

# 48. Testes obrigatórios — frontend

Expandir testes da administração organizacional.

Cobrir:

```text
botão aparece com canManage
botão não permite mutação sem permissão
abre fluxo CNES
loading
preview
seleção
resumo
confirmação
cancelar não importa
confirmar importa
erro da fonte
erro de importação
sucesso atualiza árvore
acessibilidade básica
```

Use mocks do client do ERP, nunca chame API externa no browser/teste.

---

# 49. Client web

Adicionar métodos no client já utilizado pelo painel, seguindo padrão existente.

Exemplo conceitual:

```ts
previewCnesFacilities(...)
importCnesFacilities(...)
```

Validar resposta com schemas de `@erp/contracts`.

Integrar com `useMutation`.

Não duplicar infraestrutura HTTP.

---

# 50. React Query

Preview pode ser `useMutation`, pois é uma consulta iniciada explicitamente pelo usuário e depende de parâmetros do formulário.

Import também `useMutation`.

Após sucesso:

```ts
queryClient.invalidateQueries({
  queryKey: ["service-desk", moduleInstanceId, "organization-admin"],
});
```

Evite invalidar o cache inteiro da aplicação.

---

# 51. Performance

Para um município:

- uma consulta paginada é suficiente;
- não faça uma requisição por estabelecimento durante preview;
- normalize em memória;
- busque referências locais em lote;
- busque possíveis conflitos em lote;
- importe em transação.

Evite N+1.

---

# 52. Normalização

Criar helpers determinísticos.

Nome:

```text
trim
normalização Unicode quando necessário para comparação
case-folding apenas para comparação
preservar grafia oficial para exibição
```

Telefone:

- trim;
- não inventar DDD;
- não considerar telefone como identificador.

CEP:

- armazenar string;
- preservar zeros à esquerda.

CNES:

- armazenar string;
- nunca armazenar como número se isso puder perder formatação.

CNPJ:

- se utilizado, armazenar como string;
- não usar floating point/número JS para identificadores.

---

# 53. Tipos de unidade CNES

O ERP, nesta versão, não precisa espelhar todos os tipos CNES como tipos de `OrganizationUnit`.

Todos os estabelecimentos importados entram como:

```text
OrganizationUnit.type = "FACILITY"
```

O tipo específico do CNES fica em metadata da fonte.

Exemplo:

```json
{
  "facilityTypeCode": "02",
  "facilityTypeName": "CENTRO DE SAUDE/UNIDADE BASICA"
}
```

Isso evita contaminar a enum genérica municipal com enum do SUS.

---

# 54. Campos para preview

O adapter deve tentar normalizar, quando presentes na resposta oficial:

```text
codigo_cnes
numero_cnpj_entidade
numero_cnpj
nome_razao_social
nome_fantasia
codigo_tipo_unidade
codigo_uf
codigo_municipio
endereco_estabelecimento
numero_estabelecimento
bairro_estabelecimento
codigo_cep_estabelecimento
numero_telefone_estabelecimento
endereco_email_estabelecimento
latitude_estabelecimento_decimo_grau
longitude_estabelecimento_decimo_grau
descricao_esfera_administrativa
descricao_turno_atendimento
data_atualizacao
```

**Não assuma que todos sempre existem.**

Confirme o payload real e modele como optional/nullable quando necessário.

---

# 55. Não importar estabelecimentos de outro município

Mesmo que a API retorne dado inesperado, valide:

```text
facility.municipalityCode === configuredMunicipalityCode
```

ou equivalência confirmada.

Se a API usar representação diferente, normalize explicitamente.

Nunca permitir que consulta municipal acidentalmente importe o país inteiro.

---

# 56. Feature flag / enablement

Se o ERP já possui mecanismo de capabilities/entitlements/configuração, a integração pode ser habilitada por configuração.

No mínimo:

```text
CNES integration enabled
municipality code configured
```

Se não estiver configurado:

UI:

```text
A integração CNES ainda não está configurada para este município.
```

Não exibir campo técnico de URL da API para usuário comum.

---

# 57. Não transformar em sincronização automática ainda

Nesta tarefa NÃO implementar:

```text
cron
worker periódico
BullMQ
SQS
webhook
sincronização noturna
desativação automática
RNDS
CNS de pacientes
prontuário
SISREG
SIGTAP
```

A versão inicial é:

```text
manual
preview
confirmação
import idempotente
```

A arquitetura deve permitir automação futura sem exigir reescrita do adapter.

---

# 58. Critérios de aceite funcionais

A tarefa estará completa quando:

1. administrador abre `Unidades e locais`;
2. vê `Sincronizar CNES`;
3. escolhe unidade-pai;
4. ERP consulta CNES pelo backend;
5. estabelecimentos ativos do município aparecem em preview;
6. preview não grava nada;
7. usuário seleciona registros;
8. usuário confirma;
9. novos estabelecimentos viram `FACILITY`;
10. ficam abaixo da unidade-pai escolhida;
11. segunda sincronização não duplica CNES;
12. itens alterados aparecem como alteração;
13. campos locais não são sobrescritos;
14. falha do CNES não altera banco;
15. dados de outro tenant não podem ser lidos/alterados;
16. árvore atualiza após sucesso;
17. testes passam;
18. lint/typecheck passam;
19. build passa.

---

# 59. Critérios de aceite arquiteturais

A implementação deve demonstrar:

```text
Ports & Adapters
separação de domínio e integração
Zod nas fronteiras
tenant isolation
permission enforcement
idempotência
constraints de banco
transação
observabilidade
testabilidade
sem dependência de rede no CI
```

---

# 60. O que NÃO fazer

Não:

```text
chamar CNES diretamente do React
fazer scraping
hard-code Capanema na regra de negócio
usar nome como identidade
gravar automaticamente no preview
criar duplicados
substituir hierarquia local pelo CNES
sobrescrever IP da ONT
sobrescrever ADM local
deletar unidade ausente na fonte
misturar DTO DEMAS no domínio
usar any
usar casts para mascarar schema
desabilitar TypeScript strict
ignorar tenantId
ignorar permissões
logar payload completo
adicionar Redis desnecessariamente
criar microserviço prematuro
fazer testes dependentes da internet
```

---

# 61. Estratégia de implementação

Execute nesta ordem:

## Fase A — investigação

1. leia `README.md`;
2. leia arquitetura do módulo organization;
3. leia schema Prisma;
4. leia contratos;
5. leia handlers;
6. leia repository;
7. leia rotas da API;
8. leia UI;
9. leia testes;
10. confirme padrão de auditoria;
11. confirme configuração tenant/module;
12. consulte documentação atual do DEMAS;
13. inspecione uma resposta real controlada.

Antes de grandes mudanças, produza um resumo curto do plano.

## Fase B — contrato/domínio

1. modelo canônico externo;
2. port;
3. schemas CNES internos;
4. contracts v1 de preview/import.

## Fase C — persistence

1. referência externa;
2. migration;
3. repository;
4. índices;
5. testes.

## Fase D — adapter DEMAS

1. HTTP client;
2. paginação;
3. timeout;
4. retry;
5. validação;
6. mapping;
7. testes.

## Fase E — handlers

1. preview;
2. comparison;
3. import;
4. idempotência;
5. auditoria.

## Fase F — API

1. endpoints;
2. auth;
3. permission;
4. context;
5. errors.

## Fase G — web

1. client;
2. modal/drawer;
3. preview;
4. seleção;
5. confirmação;
6. feedback;
7. invalidation.

## Fase H — qualidade

Execute os comandos reais existentes no repo equivalentes a:

```text
format
lint
typecheck
unit tests
integration tests
web tests
build
```

Corrija regressões.

---

# 62. Entrega esperada do Codex

Ao terminar, apresente:

## Resumo

```text
o que foi implementado
```

## Arquivos alterados

Lista agrupada por:

```text
domain
contracts
database
api
web
tests
docs
```

## Decisões

Explique:

```text
como município é configurado
como CNES é identificado
como idempotência funciona
como conflitos são tratados
como preview é protegido contra stale data
```

## Migration

Informe nome da migration criada.

## Testes

Informe comandos executados e resultados.

## Limitações conhecidas

Exemplo:

```text
sincronização ainda é manual
não há desativação automática
não há dados clínicos
```

## Próximos passos

Somente sugestões, sem implementar fora do escopo.

---

# 63. Documentação a criar no repositório

Adicionar documento semelhante a:

```text
docs/integrations/cnes.md
```

Com:

```text
objetivo
fonte oficial
arquitetura
configuração
fluxo preview/import
modelo de idempotência
erros
observabilidade
como testar
como habilitar em um tenant
```

Não copiar este documento inteiro; produzir documentação operacional concisa.

---

# 64. Princípio final

A implementação deve tratar o CNES como **um sistema externo de referência**, não como parte do domínio central.

O domínio continua conhecendo:

```text
OrganizationUnit
FACILITY
hierarquia
tenant
```

A integração conhece:

```text
CNES
DEMAS
payload HTTP
paginação
códigos externos
```

A camada de aplicação faz a tradução.

A fronteira desejada é:

```text
CNES / DEMAS
     ↓
adapter
     ↓
canonical external facility
     ↓
application handler
     ↓
OrganizationUnit + ExternalReference
```

Essa separação é obrigatória para que o ERP Municipal possa futuramente integrar outras fontes públicas sem acoplamento estrutural.

---

# 65. Referências oficiais

Consulte novamente antes de implementar, pois contratos externos podem mudar:

```text
DEMAS — API de Dados Abertos
https://apidadosabertos.saude.gov.br/

Swagger oficial
https://apidadosabertos.saude.gov.br/static/swagger.json

Portal de Dados Abertos do SUS — CNES
https://dadosabertos.saude.gov.br/dataset/cnes-cadastro-nacional-de-estabelecimentos-de-saude

CNES / DATASUS
https://cnes.datasus.gov.br/

IBGE — Códigos dos municípios
https://www.ibge.gov.br/explica/codigos-dos-municipios.php
```

Estado da documentação verificado para preparação desta especificação:

```text
2026-08-31
```

---

# 66. Regra de prudência para o Codex

Se durante a implementação você descobrir que:

- o payload atual da API difere desta especificação;
- a API exige autenticação;
- `offset` possui semântica diferente;
- o código municipal utilizado pelo CNES difere do IBGE configurado;
- o projeto já possui abstração equivalente a `ExternalReference`;
- existe uma infraestrutura de integrações que deve ser reutilizada;

**não force este desenho literalmente.**

Adapte a implementação ao estado real e atual do repositório, preservando os invariantes:

```text
API oficial
backend-only
preview antes da escrita
confirmação explícita
idempotência pelo CNES
tenant isolation
permissões
sem sobrescrever dados locais indevidos
sem exclusão automática
testabilidade
observabilidade
baixo acoplamento
```

Se precisar alterar uma decisão relevante, documente a razão no resumo final.
