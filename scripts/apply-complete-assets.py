#!/usr/bin/env python3
"""Aplica os assets gerados (WebP + GLB + ícones PWA) ao DARKORIA.

Deve rodar DEPOIS de:
  python3 scripts/generate-models.py
  python3 scripts/convert-images-to-webp.py

Faz, de forma idempotente:
  - troca referências .jpg -> .webp em heroes.ts, dragons.ts e
    HomeHallStage3D.tsx;
  - instala o manifest de modelos com os .glb ativos;
  - atualiza o teste que afirmava que nenhum GLB estava disponível;
  - remove os JPGs substituídos (mantém só o fundo oficial, OG image);
  - gera os ícones PWA (scripts/generate-pwa-icons.py, arte do
    dragão em scripts/icon-dragao.webp.b64 desde 2026-12-25) em
    public/assets/images/, pasta que o workflow gerar-assets commita;
  - verifica WebP/GLB/ícones e referências; falha alto se algo faltar.

Rodar de novo após aplicado não muda nada (idempotente).
"""

import json
import os
import re
import runpy
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

OFFICIAL_JPG = "darkoria_official_home_bg_1795430454058.jpg"
LOBBY_JPG = os.path.join(
    "src", "assets", "images", "darkoria_lobby_clean_bg_1797958429542.jpg"
)
PWA_ICONS = ("icon-192.png", "icon-512.png", "icon-maskable-512.png")


def fail(msg):
    sys.exit(f"apply-complete-assets: ERRO: {msg}")


def run_script(name):
    # Scripts filhos chamam sys.exit(main()): sem capturar, o SystemExit(0)
    # encerrava o apply no meio (foi o que pulou o decode do giro 360).
    try:
        runpy.run_path(os.path.join("scripts", name), run_name="__main__")
    except SystemExit as exc:
        if exc.code not in (None, 0):
            raise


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
shutil.copyfile("scripts/assets-manifest.json", "public/models/manifest.json")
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

# 4. Remove JPGs substituídos (mantém o fundo oficial p/ OG image)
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
    for d in (os.path.dirname(LOBBY_JPG), os.path.join("src", "assets")):
        try:
            os.rmdir(d)
        except OSError:
            pass

# 5. Ícones PWA a partir da arte do dragão (sem upload manual)
run_script("generate-pwa-icons.py")

# 5b. Variantes leves das artes do lobby p/ celular (lobby_*_m.webp, 640px):
# metade do peso/bitmap das cenas 864x1536, para a troca de herói e o giro
# não travarem em aparelho fraco. O código cai para a arte cheia se a
# variante ainda não existir.
run_script("generate-lobby-mobile-art.py")

# 5c. Artes do giro 360° do lobby (12 ângulos/herói, 2026-12-25; lados
# conferidos pelo mapeamento dos geradores): viajam
# em base64 versionado (scripts/lobby-360/) e são decodificadas aqui,
# para o workflow commitar os .webp sem upload manual.
run_script("decode-lobby-360.py")

# 6. Verificações finais (falha alto)
# >= 24: as artes do lobby (lobby_*.webp) também moram nesta pasta.
webps = [n for n in os.listdir(images_dir) if n.endswith(".webp")]
if len(webps) < 24:
    fail(f"esperava ao menos 24 imagens .webp, encontrei {len(webps)}")

for icon in PWA_ICONS:
    if not os.path.isfile(os.path.join(images_dir, icon)):
        fail(f"ícone PWA ausente: {icon}")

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
available = [k for k, v in manifest["assets"].items() if v.get("available")]
if len(available) != 26:
    fail(f"manifest com {len(available)} assets disponíveis, esperava 26")

print(
    f"OK: {len(webps)} WebP, {len(glbs)} GLB, {len(PWA_ICONS)} ícones PWA, "
    f"{len(available)} assets ativos no manifest."
)
