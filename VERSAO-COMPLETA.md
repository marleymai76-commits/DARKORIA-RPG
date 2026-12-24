# DARKORIA — Versão Completa (24/12/2026)

Integração de todas as modificações feitas em 24/12/2026 no repositório
`marleymai76-commits/DARKORIA-RPG`: os PRs #1, #2 e #3 mesclados na `main`,
mais as imagens WebP e os modelos 3D `.glb` que faltavam, gerados pelo
workflow `.github/workflows/gerar-assets.yml` a partir dos scripts
versionados. É um projeto completo e validado, pronto para rodar.

## O que entrou

### PR #1 — Limpeza e correções de instalação/teste
- Remoção de ~21 MB de imagens duplicadas e mídia temporária do AI Studio.
- `npm install`/`npm ci` limpo funcionando (esbuild direto removido,
  `package-lock.json` incluído).
- Teste instável `currencySync` corrigido (timeout, cleanup, workers).
- `.gitignore` ajustado e `README.md` de verdade.

### PR #2 — Preset gráfico "auto" e teste de DPR
- Cena 3D resolve o preset `auto` pelo hardware (antes caía em preset alto).
- Expectativa do teste de DPR atualizada para o teto por nível (1,25).

### PR #3 — Code-splitting por tela
- JS da abertura: 4,1 MB → ~1,5 MB (telas e Three.js sob demanda).

### Imagens WebP aplicadas
- 24 imagens convertidas (19,4 MB de JPG → 1,9 MB de WebP, −91%) e
  referências trocadas em `heroes.ts`, `dragons.ts` e `HomeHallStage3D.tsx`.
- Único JPG mantido: fundo oficial usado como ícone/OG image
  (`index.html`/`manifest.webmanifest`).

### Modelos .glb criados (26 arquivos, ~3,5 MB no total)
Gerados por código com `scripts/generate-models.py` (low-poly estilizado,
materiais PBR por parte, sem texturas), já ativos no
`public/models/manifest.json` (`available: true`). O jogo passa a usar os
modelos 3D de verdade, mantendo o fallback procedural se algo falhar.

- **Heróis** (`public/models/heroes/`, 98–116 KB cada): Kael (espada rúnica
  vermelha/dourada), Lunara (arco azul/índigo), Morvan (cajado roxo com orbe),
  Ryker (duas adagas), Theron (espadão + escudo dourado/verde).
- **Dragões** (`public/models/dragons/`, 160–177 KB cada): Ignar (fogo),
  Glacius (gelo), Noxar (sombras), Sylvara (natureza), Aetherion (luz) —
  cada um em 3 variantes: base, `_adulto` e `_ancestral` (chifres, espinhos
  e asas maiores). Estágios filhote/jovem/lendário usam o modelo base
  normalizado por altura pelo loader.
- **NPCs** (`public/models/npcs/`, 61–77 KB cada): forja, mercador,
  missoes, zaap, guia, aliado.

Todos seguem o contrato do loader: frente +Z, origem na base dos pés, nós
obrigatórios e sockets presentes, e animações com os nomes esperados
(heróis: idle/walk/run/attack/skill/defend/hit/victory/death; dragões:
idle/walk/fly/glide/takeoff/land/attack/breath/sanctuary; NPCs:
idle/walk/interact). Previews de conferência em `docs/model-previews/`.
Para regenerar: `python3 scripts/generate-models.py`.

Limites honestos: são modelos low-poly procedurais (primitivas articuladas,
sem skinning nem texturas) — um ponto de partida funcional e leve, não arte
final de artista. Monstros e chefes do registro interno ainda não têm .glb
(continuam procedurais).

## Validação (24/12/2026, do zero)
- `npm ci --ignore-scripts`: OK (472 pacotes).
- Lint (`tsc --noEmit`): 0 erros.
- Testes: **182/182** (inclui `currencySync` e `adaptiveScaler`).
- Build: OK; `dist/` com 13 MB, 61 chunks JS, 24 WebP e os 26 `.glb`.
- Os 26 `.glb` foram reparseados e carregados no `GLTFLoader` do Three.js
  com animações tocando no mixer: 26/26 OK.

## Como rodar
```bash
npm ci
npm run dev     # desenvolvimento
npm test        # testes
npm run build   # produção (dist/)
```

## Como os binários são gerados

As imagens `.webp` e os modelos `.glb` são gerados por código e commitados
pelo GitHub Actions (`.github/workflows/gerar-assets.yml`), que roda
`scripts/generate-models.py`, `scripts/convert-images-to-webp.py` e
`scripts/apply-complete-assets.py` e commita código + binários num commit
só. Para regenerar localmente:

```bash
pip install Pillow numpy
python3 scripts/generate-models.py
python3 scripts/convert-images-to-webp.py
python3 scripts/apply-complete-assets.py
```
