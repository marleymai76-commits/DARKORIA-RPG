# DARKORIA no celular: instalar o jogo (PWA) e caminho para APK

## Instalar como app (já pronto, sem custo)

O jogo em https://darkoria-rpg.vercel.app/ é um **PWA instalável**:

- **Android (Chrome):** abra o jogo e toque no botão **"Instalar"** que
  aparece embaixo da tela (ou menu ⋮ → "Instalar app"). O DARKORIA ganha
  ícone na tela inicial e abre em tela cheia, sem barra do navegador.
- **iPhone (Safari):** toque em **Compartilhar** → **Adicionar à Tela de
  Início**. O jogo mostra essa instrução na tela.
- **Atualizações:** o service worker (`public/sw.js`) busca HTML/JS/CSS
  sempre da rede primeiro (network-first) e avisa "Nova versão
  disponível" com botão para atualizar. Ele **nunca** cacheia
  `/__/auth/*` (login Google) nem `/api/*`, então o login continua
  funcionando e nenhuma versão velha fica presa.
- **Ícones:** gerados por `scripts/generate-pwa-icons.py` a partir da
  arte do lobby, rodado pelo workflow `gerar-assets` (que já commita
  `public/assets/images/` na main). Nenhum upload manual é necessário:
  ao mesclar, o workflow gera `icon-192.png`, `icon-512.png` e
  `icon-maskable-512.png` e commita junto.

> Observação: entre o merge deste PR e o commit do robô com os ícones
> (alguns minutos), o manifest aponta para ícones ainda inexistentes e o
> botão de instalar pode não aparecer. Depois do commit do robô e do
> redeploy da Vercel, a instalação libera.

## APK Android (TWA) — preparado, falta gerar e assinar

Um APK de verdade pode ser gerado como **TWA (Trusted Web Activity)**:
um app Android fino que abre o PWA em tela cheia, sem barra de URL,
usando o mesmo site. A configuração inicial está em
[`twa-manifest.json`](../twa-manifest.json) (ferramenta: Bubblewrap).

### O que falta para gerar o .apk/.aab

1. **Ambiente:** Node + JDK 17 + Android SDK (o Bubblewrap baixa/ajuda a
   configurar). Comandos típicos:
   ```bash
   npx @bubblewrap/cli init --manifest https://darkoria-rpg.vercel.app/manifest.webmanifest
   npx @bubblewrap/cli build
   ```
   Isso gera `app-release-signed.apk` (instalar direto) e
   `app-release-bundle.aab` (Play Store).
2. **Chave de assinatura (keystore):** criada no primeiro `init`.
   **Guarde o arquivo e as senhas em local seguro e nunca commite no
   GitHub** — perder a chave impede atualizar o app na Play Store.
   Nenhuma chave foi gerada neste PR, de propósito.
3. **Verificação de domínio (assetlinks):** para o TWA abrir sem barra
   de URL, publique em `https://darkoria-rpg.vercel.app/.well-known/assetlinks.json`
   o arquivo com o package name e a impressão digital SHA-256 da chave
   de assinatura. Modelo em
   [`assetlinks.example.json`](assetlinks.example.json) — substitua os
   valores pelos reais depois de gerar a chave. O `vercel.json` já
   exclui `/.well-known/` do fallback SPA.
4. **Play Store (opcional):** publicar na loja exige conta de
   desenvolvedor Google Play (taxa única de US$ 25) e o envio do `.aab`.
   Sem a loja, o `.apk` assinado pode ser compartilhado direto
   (instalação manual, com aviso do Android sobre fonte desconhecida).

### Limites honestos

- O TWA continua dependendo do site no ar (é o PWA dentro de um app);
  não é um port nativo e não funciona offline além do cache do PWA.
- Multiplayer/API continuam exigindo o host Node do `server.ts`;
  instalar o app não muda isso.
- Login Google dentro do TWA usa o mesmo domínio
  (`darkoria-rpg.vercel.app/__/auth/handler`), já autorizado.
