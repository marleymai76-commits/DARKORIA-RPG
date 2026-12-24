# Servidor do DARKORIA no Render (plano grátis)

O jogo (front) continua na Vercel: <https://darkoria-rpg.vercel.app>.
Este serviço é só o **servidor** (`server.ts`): API `/api/*` + WebSocket
`/ws/multiplayer`, que destrava multiplayer, economia autoritativa,
resgates e evolução validados no servidor.

## Passo a passo (uma vez só)

1. Criar conta em <https://render.com> entrando com o **GitHub**
   (mesma conta do repositório `DARKORIA-RPG`) e autorizar o acesso ao repo.
2. No painel do Render: **New → Blueprint**, selecionar o repositório
   `DARKORIA-RPG`. O Render lê o `render.yaml` da raiz e já propõe o
   serviço `darkoria-servidor` no plano **Free**. Confirmar em **Apply**.
3. Esperar o primeiro deploy terminar (build `npm ci --include=dev`,
   start `tsx server.ts`). A URL fica parecida com
   `https://darkoria-servidor.onrender.com`.
4. Conferir se subiu: abrir `https://darkoria-servidor.onrender.com/healthz`
   no navegador — deve responder JSON com `"ok": true`.
5. Ligar o front ao servidor, na Vercel (projeto do jogo →
   **Settings → Environment Variables**), e depois **Redeploy**:
   - `VITE_API_BASE_URL` = `https://darkoria-servidor.onrender.com`
     (o apelido `VITE_API_URL` também é aceito)
   - `VITE_WS_URL` = `wss://darkoria-servidor.onrender.com/ws/multiplayer`
     (opcional: sem ele, o WS é derivado da URL da API)
6. Abrir o jogo e testar multiplayer/resgates. A primeira chamada depois
   de um tempo parado demora (servidor acordando, ver limites abaixo).

Sem as variáveis do passo 5, nada muda: o front segue estático como hoje,
com as mensagens honestas de recurso online indisponível.

## Variáveis de ambiente

Já vêm do `render.yaml` (não precisa mexer): `NODE_ENV=production`,
`NODE_VERSION=22`, `APP_URL`, `CORS_ALLOWED_ORIGINS` (jogo + site),
`ALLOW_PAYMENT_SIMULATION=false` e `DARKORIA_SESSION_SECRET`
(gerado pelo Render).

Opcionais, para preencher depois em **Environment** no painel do Render:

| Variável | Para quê |
| --- | --- |
| `DATABASE_URL` | Postgres (ex.: Supabase) para persistência de verdade. Vazia = estado em JSON local (efêmero). Se preencher errado, o `/healthz` responde 503 e o deploy é marcado como falho — corrigir ou apagar a variável. |
| `DARKORIA_ADMIN_EMAILS` | E-mails admin extras, separados por vírgula. |
| `DATABASE_SSL` | Só `false` para Postgres local sem SSL. |
| `DARKORIA_PSP_WEBHOOK_SECRET`, `GOOGLE_PLAY_*` | Monetização real (futuro; sem isso, compras reais seguem desligadas). |

Nunca colocar segredo com prefixo `VITE_` (vai para o navegador) nem
commitar valor real no repositório.

## Limites do plano grátis (importante)

- **Dorme após ~15 min sem uso** e leva cerca de 1 minuto para acordar na
  próxima visita. Jogador pode ver espera/erro na primeira chamada.
- **Disco efêmero**: arquivos gravados pelo servidor somem a cada
  reinício/deploy. Hoje o estado autoritativo (carteiras, ledgers de
  ovos/dragões/campanha, eventos sazonais, monetização) vive em JSON em
  `.data/` (`DARKORIA_DATA_DIR`) e em memória — **vai resetar** quando o
  serviço dormir/reiniciar. Serve para testar multiplayer e economia;
  para valer com jogadores, ligar `DATABASE_URL` (Postgres) e migrar a
  persistência, ou pagar um plano com disco persistente.
- **512 MB de RAM / CPU compartilhada**: suficiente para teste e poucos
  jogadores simultâneos; multiplayer pesado pede plano pago.
- Sem `DATABASE_URL`, o `/healthz` responde `ok` mesmo assim
  (`postgres.configured: false`).

## Segurança — pendências conhecidas

- `ALLOW_PAYMENT_SIMULATION=false` no Blueprint e a simulação já é
  bloqueada quando `NODE_ENV=production`. Não ligar em produção.
- E-mail de admin ainda está fixo no código (vários arquivos) além de
  `DARKORIA_ADMIN_EMAILS` — mover tudo para variável de ambiente é um
  passo futuro.
- Credencial antiga que já esteve no repositório: se for senha real,
  trocar. Não reutilizar em nenhum serviço novo.
- CORS aceita só as origens oficiais (+ `APP_URL`/`CORS_ALLOWED_ORIGINS`);
  o WebSocket valida sessão do servidor, mas não valida `Origin`.

## Auditoria rápida do servidor (2026-12-24)

- Porta: `process.env.PORT` (Render injeta), host `0.0.0.0`. ✅
- Healthcheck: `GET /healthz` (sem segredos/PII). ✅
- CORS: origens oficiais do jogo e do site sempre permitidas. ✅
- WebSocket: `ws` no mesmo servidor HTTP, caminho `/ws/multiplayer`. ✅
- Firebase: só verificação de ID token (certificados públicos do Google);
  nenhuma chave de serviço necessária para subir. ✅
- Postgres: opcional via `DATABASE_URL`; sem ele, JSON/memória. ⚠️ efêmero
- Front: `VITE_API_BASE_URL`/`VITE_API_URL` + `VITE_WS_URL` em
  `src/config/apiConfig.ts`, com fallback same-origin. ✅
