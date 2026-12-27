# DARKORIA — Auditoria 3D (Fase 1) e padrão visual

Data: 2026-12-27. Auditoria somente leitura dos 26 GLBs reais em
`public/models/` + loaders. Nenhum modelo foi substituído nesta fase.

## Como carrega hoje

- Rig procedural nasce primeiro; o GLB troca de forma assíncrona quando
  carrega. Se falhar, o procedural fica.
- `public/models/manifest.json` é o interruptor (`available=true`):
  5 heróis, 15 dragões (base/adulto/ancestral), 6 NPCs.
  Monstros e chefes **não têm GLB** — sempre procedural.
- URLs relativas `./models/heroes/<id>.glb`,
  `./models/dragons/<id>[_adulto|_ancestral].glb`, `./models/npcs/<role>.glb`.
- Loader rejeita HTML de SPA fallback (content-type + magic `glTF`).
  DRACO/Meshopt/KTX2 configurados, mas nenhum arquivo atual os usa.
- Cache em memória com contagem de referências; escala normalizada
  (herói 2,0 m; dragão por estágio).

## Verdade dos arquivos atuais

- 26 GLBs procedurais de 531–821 KB, 14,5–24,2 mil triângulos.
- **Sem skinning em nenhum**: `skins=0`, sem `JOINTS_0/WEIGHTS_0`.
  Animação gira nós rígidos (boneco articulado), sem deformação de pele.
- Texturas JPEG **192×192** genéricas reutilizadas entre modelos,
  tingidas por cor. PBR nominal (baseColor+normal+metallicRoughness),
  sem AO, sem emissive map, sem pintura por personagem.
- Heróis: idle/walk/run/attack/skill/defend/hit/victory/death
  (**falta dodge/esquiva**). Dragões: idle/walk/fly/glide/takeoff/land/
  attack/breath/sanctuary (**falta roar/rugido e montaria dedicada**).
- Conclusão honesta: **não é dark fantasy realista AAA**. É low-poly
  procedural segmentado. Todos os 26 estão **reprovados** no padrão
  novo (ver validação no 3D Studio) e seguem no jogo só como versão
  atual até existir modelo aprovado para trocar, com rollback.

## Por que pode desaparecer / voltar ao antigo

1. Corrida do manifest na primeira cena (corrigido neste pacote:
   o rig não decide mais antes do manifest voltar).
2. Rewrite SPA transformava GLB faltante em HTML 200 (corrigido:
   `/models/` fora do rewrite + cache revalidável).
3. Service worker stale-while-revalidate em `/models/*` sem hash no
   nome: modelo novo pode aparecer só na segunda abertura.
4. Perda de contexto WebGL apaga a cena inteira até rebuild.
5. Frustum não é causa em herói/dragão (`frustumCulled=false`).

## Preservação

Modelos são camada visual separada: conta/progresso vivem por IDs
(`heroId`, `dragonId`, estágio) no save/Firebase. Trocar GLB mantendo
chave/URL não toca conta, inventário, ovos nem progresso.

## Padrão obrigatório (Fase 3)

Dark fantasy realista. Proibido: Roblox, Lego/blocos, anatomia
infantilizada, cabeça/mão/pé desproporcional, textura plástica,
modelo genérico sem personalidade.

- Anatomia realista, rosto completo e expressivo, proporções naturais.
- Armadura detalhada; dragão com escamas individuais.
- PBR completo: baseColor + normal + metallicRoughness (+AO/emissive
  quando houver), textura pintada por personagem (atlas 1–2K, KTX2).
- Skinning real com pesos; nós obrigatórios por categoria.
- LOD0/1/2 + Draco/Meshopt para caber no Android fraco.
- Orçamentos e animações obrigatórias estão codificados em
  `src/game/three/modelValidation3d.ts` e são cobrados no Studio:
  herói idle/walk/run/attack/defend/dodge/hit/death; dragão
  idle/walk/run/ asas/takeoff/fly/land/roar/breath/mounted/mounted_fly.

## Integração segura (Fase 6)

1. Importar e validar no **Admin → 3D Studio**.
2. Aprovar só passa se a validação passar (o botão bloqueia o resto).
3. Troca no jogo é versionada (arquivo novo + manifest), nunca
   apagando o anterior antes de confirmar no aparelho.
4. Rollback = voltar `available`/URL no manifest; save intacto.

## O que falta para qualidade premium de verdade

Escultura/retopologia fiel às referências (Kael/Lunara/dragões),
skinning, textura pintada por personagem, cabelo/capa/membrana,
animações densas e LOD/compressão. Isso é produção de arte 3D
(Blender/artista ou image-to-3D profissional) — o pipeline agora
mede, aprova/reprova e integra sem risco; ele não inventa a arte.
