# DARKORIA

RPG de ação 3D multiplayer em mundo sombrio, com 5 heróis lendários, 5 dragões companheiros, mundo aberto explorável, chefes em 3 fases, guildas, raids, arena PvP, trilha sonora dinâmica e otimização para Android.

Feito com React + TypeScript + Vite + Three.js no front-end e um servidor Express com WebSocket (`server.ts`) no back-end, com Firebase para contas/dados.

## Como rodar localmente

Pré-requisito: Node.js >= 22.6.

```bash
npm ci           # instala exatamente as versões do package-lock.json
npm run dev      # sobe a API e o front-end (tsx server.ts)
```

Variáveis de ambiente: copie `.env.example` para um `.env` local e preencha os valores. Nunca versione segredos.

## Validação

```bash
npm run lint     # tsc --noEmit
npm test         # vitest run
npm run build    # vite build -> dist/
```

## Assets

As imagens do jogo ficam em `public/assets/images/` e são referenciadas por URL (`/assets/images/...`). A única exceção é o fundo do lobby em `src/assets/images/`, importado pelo componente do salão principal e empacotado pelo Vite.
