# Organização de arquivos entre frontend e backend Context

**Gathered:** 2026-11-11
**Spec:** `.specs/features/frontend-backend-layout/spec.md`
**Status:** Implemented and verified

---

## Feature Boundary

Reorganizar a API e os recursos de backend em `backend/`, mantendo a estrutura frontend na raiz exigida pelo Figma Make, as dependências/comandos pnpm na raiz e o comportamento atual. Não integrar a UI à API.

---

## Implementation Decisions

### Layout e comandos

- O usuário inicialmente escolheu `frontend/` e `backend/` com `package.json`, lockfile e scripts pnpm mantidos na raiz.
- Os comandos de desenvolvimento e banco devem continuar sendo acionados da raiz.
- A configuração local Figma Make foi verificada: `.figma/make/dev.json` espera `src/**/*` na raiz para HMR e `.figma/make/deploy-preview` publica `dist/` na raiz.
- Após conhecer essa restrição, o usuário escolheu: “Mover API/Prisma/testes para `backend/`; manter `src/`, `index.html`, `public/` e Vite na raiz”.
- Manter `src/`, `index.html`, `public/` e `vite.config.ts` na raiz para preservar o preview gerenciado.
- API, schema, migrações, seed, saída gerada do Prisma e testes da API pertencem a `backend/`.

### CSV e privacidade

- O usuário autorizou mover o CSV para `backend/data/` e ignorar arquivos CSV nesse diretório.
- Não ler, reproduzir ou imprimir dados do arquivo.
- Preservar o conteúdo byte a byte ao mover o arquivo local.

### Preservação de comportamento

- O usuário confirmou explicitamente que a mudança é organizacional.
- A interface permanece com dados locais em memória e sem chamadas à API.
- Manter endereços, autenticação, contratos da API e operações do seed.

### Agent's Discretion

- Manter `vite.config.ts`, `tsconfig.json` e `prisma.config.ts` na raiz quando isso preservar uma instalação/execução única; atualizar seus caminhos para os diretórios novos.
- Atualizar a documentação e comandos de teste para apontar para os novos locais.

### Declined / Undiscussed Gray Areas → Assumptions

- A API continua na porta 3001, e o Vite conserva a porta e proxy configurados atualmente.
- O CSV ignorado não será disponibilizado para ambientes clonados; o guia explicará que precisa ser obtido e colocado localmente.
- A pasta não é um repositório Git, portanto não haverá commits ou provas vinculadas a `HEAD`.

---

## Specific References

- O usuário pediu organizar arquivos entre frontend e backend.
- O usuário escolheu manter `package.json` e comandos pnpm na raiz.
- O usuário autorizou mover o CSV local para `backend/data/` e ignorá-lo no Git.
- O usuário solicitou preservar o comportamento existente.

## Deferred Ideas

- Integrar as telas do frontend com a API persistida.
- Separar instalação e dependências em workspaces independentes, se necessário no futuro.
