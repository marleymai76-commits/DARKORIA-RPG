# Banco de dados do DARKORIA (Postgres grátis + economia autoritativa)

Hoje o servidor no Render (plano grátis) guarda o estado autoritativo —
saldo, inventário, resgates, evolução e loja — em memória + arquivo JSON no
disco **efêmero**: quando o serviço dorme/reinicia, esse estado reseta.

Com um Postgres grátis ligado via `DATABASE_URL`, esse mesmo estado passa a
viver no banco e **sobrevive a reinícios**. Sem `DATABASE_URL`, nada muda:
o servidor segue exatamente no modo atual (fallback JSON).

> **Regra de ouro:** a connection string do banco é um segredo. Ela vai
> **só** no painel do Render (Environment). Nunca cole no chat, nunca
> commite no GitHub, nunca coloque com prefixo `VITE_` (iria para o
> navegador do jogador).

## O que o código já faz sozinho

Ao subir com `DATABASE_URL` preenchida, o servidor:

1. Roda migrações **idempotentes** (pode reiniciar quantas vezes for):
   cria `darkoria_state_snapshot`, `darkoria_player_wallets`,
   `darkoria_idempotency_keys` e registra `002_authoritative_state` em
   `schema_migrations`. SQL em `src/db/migrations/002_authoritative_state.sql`.
2. Se já houver estado no banco, ele vira a fonte da verdade (o JSON local
   é ignorado). Se o banco estiver vazio e houver JSON local, o JSON é
   gravado no banco como ponto de partida (seed).
3. A cada mudança de estado (compra, resgate, evolução etc.), grava o
   snapshot atualizado + espelho de carteiras + chaves de idempotência,
   numa transação só.
4. O `/healthz` passa a mostrar `postgres` e `persistence`
   (`migrated`, `revision`, `lastSavedAt`) — sem segredos. Se a
   `DATABASE_URL` estiver errada, o `/healthz` responde **503** e o deploy
   é marcado como falho: corrija a variável ou apague-a para voltar ao
   modo JSON.

A validação autoritativa continua no servidor: o cliente **nunca** informa
preço nem saldo final. Nas rotas de loja/resgate/evolução o servidor lê o
catálogo dele, confere saldo/estoque/requisitos, debita e credita — e cada
operação carrega uma chave de idempotência, então repetir a mesma chamada
(duplo clique, retry de rede, reinício no meio) não credita duas vezes.

## Passo manual (uma vez só, ~10 minutos)

Escolha **uma** das opções gratuitas. Neon costuma ser o caminho mais
simples para o Render; Supabase também funciona.

### Opção A — Neon (recomendada)

1. Criar conta grátis em <https://neon.tech> (pode entrar com o GitHub).
2. **Create project** (nome ex.: `darkoria`), região mais perto do Render
   (o serviço está em Virginia/EUA — escolha uma região dos EUA se houver).
3. Na tela do projeto, em **Connection string / Connect**, copiar a
   connection string do Postgres (começa com `postgresql://...` e inclui
   `?sslmode=require`). Use a string **pooled** se ela for oferecida.
4. Ir ao passo **"Colar no Render"** abaixo.

### Opção B — Supabase

1. Criar conta grátis em <https://supabase.com> (pode entrar com o GitHub).
2. **New project** (nome ex.: `darkoria`), definir a senha do banco e
   guardá-la no seu gerenciador de senhas — ela faz parte da connection
   string e não deve ir para o chat nem para o repositório.
3. Em **Project Settings → Database → Connection string**, copiar a URI do
   **Transaction pooler** (porta `6543`), trocando `[YOUR-PASSWORD]` pela
   senha do passo 2. Garanta `?sslmode=require` no final se não vier.
4. Ir ao passo **"Colar no Render"** abaixo.

### Colar no Render

1. Abrir <https://dashboard.render.com> → serviço do servidor do DARKORIA
   (o `darkoria-rpg.onrender.com`).
2. **Environment** → **Add Environment Variable**:
   - Key: `DATABASE_URL`
   - Value: a connection string copiada (colar direto, sem aspas).
3. **Save Changes**. O Render faz redeploy sozinho.
4. Conferir: abrir `https://darkoria-rpg.onrender.com/healthz` — deve
   responder `"ok": true`, `"postgres": {"configured": true,
   "connected": true, ...}` e `"persistence": {"migrated": true, ...}`.
   A primeira chamada pode demorar ~1 min (servidor acordando).
5. Jogar um pouco (comprar/resgatar algo), esperar o serviço reiniciar ou
   fazer **Manual Deploy** no Render e conferir que saldo/inventário
   continuam lá.

Não precisa rodar SQL na mão: as tabelas são criadas na inicialização.
Se quiser conferir no painel do Neon/Supabase, as tabelas são
`darkoria_state_snapshot`, `darkoria_player_wallets`,
`darkoria_idempotency_keys` e `schema_migrations`.

## Voltar atrás (rollback)

Apagar a variável `DATABASE_URL` no Render e salvar: o servidor volta ao
modo JSON efêmero atual. Os dados que estavam no banco continuam lá;
religar a mesma `DATABASE_URL` retoma de onde parou.

## Limites e próximos passos (honesto)

- **1 instância:** o desenho assume um único servidor (Render grátis).
  Rodar 2+ instâncias ao mesmo tempo exigiria trava entre processos.
- O snapshot é gravado inteiro a cada mudança (com debounce/coalescência).
  Para a escala atual é leve; com muitos jogadores, o caminho é migrar
  para o schema relacional completo já desenhado em
  `src/db/migrations/001_supabase_postgres_schema.sql` (ainda não executado
  automaticamente) e gravar só a linha do jogador alterado.
- Ledgers separados (monetização, Play Billing, economia premium, eventos
  sazonais, admin) ainda vivem em arquivos JSON próprios — fora do escopo
  desta etapa mínima. O que esta etapa cobre é o estado principal do
  `server.ts`: saldo/inventário/loja, resgates (missões, conquistas, passe,
  recompensa diária, capítulos), evolução (dragões/heróis), campanha, ovos
  e chaves de idempotência.
- Plano grátis do banco tem limites próprios (armazenamento/conexões e,
  no Supabase, pausa por inatividade prolongada). Para o lançamento
  inicial é suficiente; acompanhar o uso no painel do provedor.
