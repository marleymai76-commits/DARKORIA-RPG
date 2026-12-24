#!/usr/bin/env python3
"""Aplica os assets gerados (WebP + GLB) ao código do DARKORIA.

Deve rodar DEPOIS de:
  python3 scripts/generate-models.py
  python3 scripts/convert-images-to-webp.py

Faz, de forma idempotente:
  - troca referências .jpg -> .webp em heroes.ts, dragons.ts e
    HomeHallStage3D.tsx (o fundo do lobby passa a ser servido de
    public/assets/images/, como as demais imagens);
  - instala o manifest de modelos com os .glb ativos
    (scripts/assets-manifest.json -> public/models/manifest.json);
  - atualiza o teste que afirmava que nenhum GLB estava disponível;
  - remove os JPGs substituídos (mantém só o fundo oficial, usado como
    ícone/OG image em index.html);
  - verifica que existem 24 .webp e 26 .glb e que toda imagem
    referenciada existe; falha alto se algo faltar.

Rodar de novo após aplicado não muda nada (idempotente).
"""

import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

OFFICIAL_JPG = "darkoria_official_home_bg_1795430454058.jpg"
LOBBY_JPG = os.path.join(
    "src", "assets", "images", "darkoria_lobby_clean_bg_1797958429542.jpg"
)


def fail(msg):
    sys.exit(f"apply-complete-assets: ERRO: {msg}")


def replace_in(path, pairs):
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    original = text
    for old, new in pairs:
        text = text.replace(old, new)
    if text != original:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(text)
        print(f"atualizado: {path}")


# 1. Referências de imagem .jpg -> .webp
for path in ("src/data/heroes.ts", "src/data/dragons.ts"):
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    new_text = text.replace(".jpg'", ".webp'")
    if new_text != text:
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(new_text)
        print(f"atualizado: {path}")

replace_in(
    "src/components/HomeHallStage3D.tsx",
    [
        (
            "import darkoriaCleanLobbyBg from "
            "'../assets/images/darkoria_lobby_clean_bg_1797958429542.jpg';",
            "const darkoriaCleanLobbyBg = "
            "'/assets/images/darkoria_lobby_clean_bg_1797958429542.webp';",
        ),
        (
            "'/assets/images/darkoria_official_home_bg_1795430454058.jpg'",
            "'/assets/images/darkoria_official_home_bg_1795430454058.webp'",
        ),
    ],
)

# 2. Manifest de modelos com os GLBs ativos
shutil.copyfile(
    "scripts/assets-manifest.json", "public/models/manifest.json"
)
print("instalado: public/models/manifest.json")

# 3. Teste que afirmava GLB indisponível
replace_in(
    "src/__tests__/modelsOverhaul3d.test.ts",
    [
        (
            "expect(parsed.assets['hero:kael'].available).toBe(false);",
            "expect(parsed.assets['hero:kael'].available).toBe(true); "
            "// GLBs low-poly gerados e incluidos "
            "(scripts/generate-models.py)",
        )
    ],
)

# 4. Remove JPGs substituídos (mantém o fundo oficial p/ ícone/OG)
images_dir = os.path.join("public", "assets", "images")
for name in sorted(os.listdir(images_dir)):
    if name.lower().endswith(".jpg") and name != OFFICIAL_JPG:
        webp = os.path.join(images_dir, name[:-4] + ".webp")
        if not os.path.isfile(webp):
            fail(f"WebP correspondente ausente para {name}; não removo o JPG")
        os.remove(os.path.join(images_dir, name))
        print(f"removido: {images_dir}/{name}")

if os.path.isfile(LOBBY_JPG):
    lobby_webp = os.path.join(
        images_dir, "darkoria_lobby_clean_bg_1797958429542.webp"
    )
    if not os.path.isfile(lobby_webp):
        fail("WebP do fundo do lobby ausente; não removo o JPG de src/")
    os.remove(LOBBY_JPG)
    print(f"removido: {LOBBY_JPG}")
    # limpa diretórios vazios src/assets/images e src/assets
    for d in (os.path.dirname(LOBBY_JPG), os.path.join("src", "assets")):
        try:
            os.rmdir(d)
        except OSError:
            pass

# 5. Verificações finais (falha alto)
webps = [n for n in os.listdir(images_dir) if n.endswith(".webp")]
if len(webps) != 24:
    fail(f"esperava 24 imagens .webp, encontrei {len(webps)}")

glbs = []
for base, _dirs, files in os.walk(os.path.join("public", "models")):
    glbs += [f for f in files if f.endswith(".glb")]
if len(glbs) != 26:
    fail(f"esperava 26 modelos .glb, encontrei {len(glbs)}")

for path in (
    "src/data/heroes.ts",
    "src/data/dragons.ts",
    "src/components/HomeHallStage3D.tsx",
):
    with open(path, encoding="utf-8") as fh:
        text = fh.read()
    if ".jpg" in text:
        fail(f"ainda há referência .jpg em {path}")
    for ref in re.findall(r"/assets/images/([\w.-]+\.webp)", text):
        if not os.path.isfile(os.path.join(images_dir, ref)):
            fail(f"imagem referenciada não existe: {ref} (em {path})")

with open("public/models/manifest.json", encoding="utf-8") as fh:
    manifest = json.load(fh)
available = [
    k for k, v in manifest["assets"].items() if v.get("available")
]
if len(available) != 26:
    fail(f"manifest com {len(available)} assets disponíveis, esperava 26")

print(
    f"OK: {len(webps)} WebP, {len(glbs)} GLB, "
    f"{len(available)} assets ativos no manifest."
)
