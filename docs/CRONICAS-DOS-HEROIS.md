# Crônicas de Darkoria — As Memórias dos Heróis

Fundação implementada em 2026-12-29 (Prompt Mestre das Crônicas, Homer + equipe).

## Regra de ouro

As histórias de Kael, Morvan e Lunara **ainda serão escritas e aprovadas pelo
administrador**. Nada neste sistema é cânone: os 15 capítulos (5 por herói)
nascem `aguardando_aprovacao`, sem texto de narração, e não podem ser
descobertos, ouvidos nem completados. As propostas de capítulos ficam fora
do jogo, aguardando aprovação.

## O que já funciona

- Catálogo em `src/data/heroChronicles.ts`: 3 heróis × 5 capítulos na
  estrutura do dono (Origens → Cicatrizes → Segredos → Chamado → Destino),
  ponto Memória Antiga em região real do jogo (`src/data/maps.ts`),
  espalhados pelo mundo.
- Diário: aba **Memórias dos Heróis** no Diário de Aventura, com estado
  honesto por capítulo (Aguardando aprovação / Bloqueado / Descoberto /
  Concluído), botões de 44px, preto/dourado/laranja.
- Narração: quando um capítulo for aprovado (status + texto no catálogo),
  o botão **Ouvir narração** lê o texto aprovado com a voz do aparelho
  (`src/services/freeVoice.ts`, custo zero), legenda na tela, pausar,
  continuar e pular/parar. Nada carrega no início; só com toque.
- Save: progresso dentro de `explorationJournal.heroChronicles` — nenhuma
  chave nova no perfil (limite de chaves do Firestore), união aparelho ×
  nuvem em `profileMerge` (conquista nunca volta para trás), sem
  recompensa e sem tocar economia, inventário, dragões ou campanha.
- Admin: aba **Crônicas dos Heróis** no Centro de Comando (só admin),
  somente leitura nesta fase. Ativar capítulo exige texto aprovado
  entrando pelo catálogo em pacote revisado.

## O que falta (depende do administrador)

1. Aprovar/ajustar as propostas dos 15 capítulos.
2. Texto final de narração por capítulo aprovado.
3. Voz: única, por herói ou Lunara narrando (decisão do dono); TTS do
   aparelho é o padrão custo zero até lá.
4. Pontos Memória Antiga interativos no mundo 3D (símbolo, aproximação,
   câmera curta opcional) — fase seguinte, depois do texto aprovado.
5. Painel admin de edição com log — só com backend validado no servidor;
   nesta fase a ativação é por catálogo revisado, sem buraco de segurança.
