# Organização do frontend em `frontend/` Context

**Gathered:** 2026-11-11
**Spec:** `.specs/features/frontend-directory-layout/spec.md`
**Status:** Tasks approved; ready for execution

---

## Feature Boundary

Mover os arquivos de interface para `frontend/`, manter configuração de pacotes e dependências compartilhadas na raiz, colocar as documentações do projeto em `docs/` e ajustar caminhos de execução e build sem alterar o comportamento da aplicação.

---

## Implementation Decisions

### Estrutura do frontend

- Mover `src/`, `public/`, `index.html`, `vite.config.ts` e `revisao-datas-internacao.txt` para `frontend/`.
- Manter `.env`, `.env.example`, `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `.gitignore`, `.gitattributes`, `node_modules/`, `.github/skills/tlc-spec-driven/` e `README.md` na raiz.
- Manter `.mise.toml` e `.figma/` na raiz como configuração do ambiente.
- Manter os comandos pnpm na raiz e atualizá-los para usar o frontend em `frontend/`.

### Build e Figma Make

- O usuário escolheu `frontend/public/dist` como destino oficial do build e do preview.
- Adaptar os comandos e scripts de preview existentes para esse destino.
- O usuário escolheu mover o frontend mesmo aceitando que o preview gerenciado do Figma Make possa exigir ajustes externos, pois a integração atualmente espera caminhos na raiz.
- Para evitar recursão da pasta pública, o usuário escolheu configurar a saída diretamente em `frontend/public/dist/`, desativar a cópia pública automática no build e copiar os assets explicitamente, excluindo o diretório de saída.

### Documentação e ferramentas TLC

- Mover a documentação do projeto, incluindo `.specs/features/`, para `docs/`; manter `README.md` na raiz e a skill TLC em `.github/skills/tlc-spec-driven/`.
- Usar `docs/specs/` como localização física dos artefatos TLC e manter `.specs/` na raiz como ponto de compatibilidade para os scripts da skill.
- Mover o conteúdo de `AGENTS.md` para `docs/AGENTS.md` e manter os arquivos de agente necessários na raiz como ponteiros mínimos para descoberta.
- Atualizar caminhos mencionados na documentação.

### Preservação de comportamento

- Não conectar o frontend à API nem alterar rotas, autenticação, schema ou importação de dados.
- Manter API e recursos de banco em `backend/`, com `prisma.config.ts` dentro de `backend/`.

### Agent's Discretion

- Escolher a implementação mais simples e multiplataforma para os scripts pnpm da raiz iniciarem o Vite com `frontend/` como raiz.
- Preservar arquivos de build existentes até verificar e validar o novo destino; não incluir artefatos gerados no controle de versão.

### Declined / Undiscussed Gray Areas → Assumptions

- Não há decisões recusadas. O usuário confirmou o risco de que o preview gerenciado do Figma Make possa precisar de ajuste externo.

---

## Specific References

- O usuário especificou que `index.html`, `vite.config.ts`, `revisao-datas-internacao.txt`, `public/` e `src/` devem ficar em `frontend/`.
- O usuário especificou que `prisma.config.ts` deve ir para `backend/`, e `dist/` para dentro de `public/`.
- O usuário especificou que as documentações do projeto, incluindo `specs/features/`, devem ficar em `docs/`, mantendo `README.md` na raiz e a skill TLC em seu local atual.

## Deferred Ideas

- Reconstruir a integração gerenciada do Figma Make para suportar diretamente a nova raiz `frontend/`.
- Separar a instalação de dependências em workspaces independentes.
