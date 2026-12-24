# DARKORIA — Segurança e economia: o que mudou e o que fazer manualmente

Este documento acompanha o PR de segurança/economia. Nada aqui contém
segredos reais: valores de verdade vão só nos painéis (Render/Firebase),
nunca no repositório.

## 1. Credencial antiga removida do código — AÇÃO MANUAL URGENTE

Uma credencial antiga que estava numa lista de exclusão de backup em
`src/server/adminRoutes.ts` foi removida do código atual (o valor não é
reproduzido aqui nem no PR).

Isso **não** apaga o passado:

1. **Troque a credencial** onde ela era usada, assumindo que ela vazou
   (o repositório e o histórico são públicos).
2. **Limpe o histórico do Git** se quiser remover o valor dos commits
   antigos (ex.: `git filter-repo` + force-push coordenado). Isso
   reescreve a `main` e exige re-clonar em todo lugar — faça com calma,
   fora de horário de jogo, e avise quem tiver clone. Trocar a
   credencial (passo 1) é o que realmente protege; limpar histórico é
   higiene.
3. Confira se a mesma credencial foi reutilizada em outro serviço e
   troque lá também.

## 2. Admin só por variável de ambiente — AÇÃO MANUAL NO RENDER

Não há mais e-mail de administrador hardcoded (eram 6 lugares: 4 no
servidor, 1 no cliente, 1 nas regras do Firestore).

- **Servidor (Render):** defina `DARKORIA_ADMIN_EMAILS` com o(s)
  e-mail(s) verificado(s) do administrador, separados por vírgula:
  Render → serviço do servidor → Environment → Add Environment Variable.
  Sem essa variável, **ninguém** é admin por e-mail (fail closed) e o
  painel para de abrir — configure antes/até junto do deploy deste PR.
- **Cliente:** não decide mais admin por e-mail; pergunta ao servidor
  (`GET /api/admin/me`) ou ao documento `admins/{uid}` do Firestore.
- **Firestore:** `isAdmin()` nas regras aceita custom claim `admin` ou o
  documento `admins/{uid}`. Para manter acesso admin direto no Firestore
  (listar usuários, presentes, apagar ranking), crie manualmente no
  console do Firebase: coleção `admins`, documento com ID = seu UID,
  campos `uid` (string, seu UID), `email` (string), `role` = `admin`,
  `grantedAt` (timestamp). Sem isso, operações admin direto no Firestore
  param de funcionar mesmo com a env do Render certa.

## 3. Regras do Firestore — AÇÃO MANUAL NO FIREBASE

As regras novas estão em `firestore.rules`, mas o repositório **não**
tem `firebase.json`/deploy automático de regras: publicar é manual.

1. Firebase Console → Firestore Database → aba **Regras**.
2. Cole o conteúdo inteiro de `firestore.rules` deste PR e clique em
   **Publicar**. (Guarde uma cópia das regras atuais antes, para voltar
   atrás se algo quebrar.)
3. Teste logo depois: entrar no jogo logado, jogar um pouco, fechar e
   reabrir (save na nuvem), abrir o ranking e, se for admin, o painel.

O que as regras novas fazem (mitigação, tetos generosos para não quebrar
save legítimo):

- Validam o **interior** de `profileData`: moedas/cristais com tipo e
  teto, nível/XP, inventário e listas com tamanho máximo, economia e
  estatísticas com tipos/tetos.
- Limitam o **salto** de moedas/cristais numa única sincronização do
  dono (presente de admin não é afetado).
- Ranking: chefes/abates só sobem e com salto limitado por atualização,
  além dos limites que já existiam (nível, poder, dragões).

Limite honesto: quem edita o próprio save ainda consegue inflar dentro
dos tetos, repetindo sincronizações. Economia de verdade autoritativa é
o servidor Node; as regras são a rede de segurança enquanto ele não é a
fonte única.

## 4. Convites: bônus de quem convida validado no servidor

- Quem convida precisa **entrar logado uma vez** (e-mail verificado)
  para o código ser registrado no servidor; o painel "Convide e ganhe"
  já mostra o código certo para quem está logado.
- Amigo novo com conta verificada (até 30 dias do primeiro acesso) que
  entra pelo link gera **1.000 de ouro + 20 cristais** para quem
  convidou, creditados na carteira do servidor.
- Proteções: um convite premiado por conta nova (para sempre),
  anti-auto-convite (mesmo uid ou mesmo playerId) e teto de **5
  convites premiados por dia** por convidador.
- Sem servidor (front estático ou Render dormindo), o jogo segue normal:
  só o bônus de quem convida não paga; as boas-vindas do convidado
  continuam locais.
- Atenção: no plano grátis do Render o disco é efêmero — redeploy pode
  zerar registros de convite. Resolve quando o Postgres virar a fonte
  de verdade.

Endpoints: `POST /api/referral/register`, `POST /api/referral/claim`,
`GET /api/referral/status` (todos exigem token Firebase de conta com
e-mail verificado).

## 5. Chat com filtro básico pt-BR

Servidor (chat global, sala e mundo) e cliente aplicam o mesmo filtro
(`src/services/chatFilter.ts`): mascara palavrões comuns (incluindo
variações com acento/leetspeak/letras repetidas, sem bloquear palavras
inocentes como "computador"), remove links (`[link removido]`), reduz
spam visual (caracteres repetidos, CAIXA ALTA integral) e o servidor
barra repetir a mesma mensagem em seguida. Mute/ban do painel continuam
valendo. É filtro básico por lista — não substitui moderação humana.

## Checklist pós-merge

- [ ] Credencial antiga trocada onde era usada (e histórico limpo, se decidido).
- [ ] `DARKORIA_ADMIN_EMAILS` definida no Render; painel admin abre logado.
- [ ] Documento `admins/{uid}` criado no Firestore (se usar admin direto lá).
- [ ] Regras novas publicadas no Firebase e save/ranking testados.
- [ ] Convite testado com uma conta nova de verdade (bônus cai para quem convidou).
- [ ] Chat testado: palavrão mascarado, link removido, repetição barrada.
