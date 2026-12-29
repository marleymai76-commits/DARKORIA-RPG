# Auditoria técnica geral da beta — 2026-12-29

Equipe: Homer (líder/executor) + especialistas de segurança/dados do jogador,
desempenho/celular fraco e uso real/bloqueadores da beta. Claude/Copilot não
participaram desta auditoria. Escopo: jogo, site, servidor Render, banco Neon,
headers ao vivo, cache/PWA, economia e funil site → jogar.

## Corrigido neste pacote

1. **C1 (crítico) — boot não apaga mais o banco.** Erro de leitura do snapshot
   no Postgres era tratado como "banco vazio" e o estado local efêmero era
   gravado por cima, apagando saldos/dragões/campanha. Agora: leitura distingue
   vazio × erro; em erro, gravações no banco ficam bloqueadas e `/healthz`
   responde 503. Conquista nunca volta para trás.
2. **C3 (crítico) — travas de farm pela API.** Venda de equipamento de 1 em 1
   com teto de 30 mil moedas/24h por conta; recompensa de partida com
   intervalo mínimo de 15s e teto de 80 mil moedas/24h (trunca, não pune);
   seed de carteira nova com teto de iniciante para convidado sem vínculo
   (conta Google mantém migração do progresso); idempotência escopada por
   jogador/rota em venda e partida.
3. **Ditado por voz liberado.** O header `microphone=()` bloqueava o próprio
   jogo; agora `microphone=(self)`, câmera/GPS continuam desligados.
4. **Celular fraco (Galaxy A25) mais leve.** Modo automático agora resolve eco
   também fora da batalha: lobby não pré-carrega 11 ângulos nem brasas,
   abertura sem efeitos pesados, palco dos dragões com DPR/antialias/sombra/
   textura reduzidos no eco — palco visual inalterado.
5. **Cache sob controle.** Service worker v3 com teto de 180 entradas, JS/CSS
   network-first; `immutable` só para arquivo com hash; imagens públicas e
   modelos com cache renovável (trocar arte com mesmo nome volta a aparecer).
6. **Loja honesta na web.** Sem ponte nativa da Play Store, o painel mostra
   "Em breve — na fase beta nada é vendido com dinheiro real" em vez de botão
   Comprar que não comprava.
7. **SEO real.** `robots.txt` e `sitemap.xml` de verdade no jogo e no site
   (antes 404/HTML do SPA); site com HSTS e link do TikTok @darkoria.rpg nos
   canais oficiais.
8. **Trava de regressão.** Teste conta as chaves do perfil na nuvem (39/40 do
   limite da regra do Firestore) para a próxima chave não quebrar o save em
   silêncio. Pacote renomeado para `darkoria-rpg` versão `0.1.0-beta`.

## Fechado no pacote dos 26% (2026-12-29)

- **C2 — credencial secreta do convidado.** O aparelho gera um segredo,
  guarda no navegador e o servidor guarda só o hash (no snapshot do
  Postgres). Sessão de convidado só sai com o segredo certo; saber o
  playerId não basta mais. Convidado antigo registra o segredo na
  primeira entrada com o cliente novo, sem perder conquista.
- **A1 — estados fora do Postgres.** Premium/skins, referral, billing da
  Play, monetização, bans/mutes/auditoria do admin e eventos sazonais
  entram no snapshot autoritativo, com restauração que mescla sem
  apagar registro local.
- **Funil agregado.** Telemetria aponta para o próprio servidor
  (`/api/telemetry`), que guarda só contagem por dia/evento
  (abrir → login → primeira batalha → erro), sem identidade. Leitura
  em `/api/telemetry/funnel`, só admin. Opt-out e Do Not Track valem.
- **Jogador novo guiado.** Sem batalha jogada, o cartão do lobby aponta
  a primeira batalha da Campanha (Primeiros passos), não um portal.

## Ainda aberto (próximo pacote / decisão do dono)

- **Backup do banco inativo** (manual, um passo por vez): segredos no GitHub +
  renomear workflow + rodada verde + teste de restauração. Guia em
  `docs/BACKUP-BANCO.md`.
- Confirmar no painel do Render: `NODE_ENV=production`,
  `ALLOW_PAYMENT_SIMULATION=false`, `DARKORIA_ADMIN_EMAILS`.
- Arte embutida em JS (Diário ~1,2 MB) e arte leve do lobby com sufixo novo
  para o eco: pacote de desempenho seguinte.
- Decisões do dono: login e-mail/senha (ativar ou assumir Google+Convidado),
  e-mail de suporte do jogo, texto da montaria no site ("ao concluir a
  Temporada 1") × data anunciada da Temporada 2, testes no Galaxy A25.

## Medições da auditoria (2026-12-29)

- Servidor saudável, Postgres conectado; jogo e site 200.
- JS principal do jogo ~908 KB (gzip ~263 KB); site ~541 KB.
- Testes: suíte completa verde após o pacote (ver PR), tipos limpos, build ok.
- Não verificado: FPS real nos aparelhos, ditado após o header (testar no
  A25/S25 Ultra), variáveis dos painéis Render/Vercel.
