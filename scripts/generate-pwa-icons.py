#!/usr/bin/env python3
"""Gera os ícones PWA do DARKORIA a partir da arte já versionada.

Fonte: public/assets/images/lobby_lunara.webp (arte oficial do lobby);
se ela não existir, usa o fundo oficial em JPG.
Saída (em public/assets/images/, pasta que o workflow gerar-assets
já commita na main):
  - icon-192.png           (192x192, purpose any)
  - icon-512.png           (512x512, purpose any)
  - icon-maskable-512.png  (512x512, purpose maskable, com margem segura)

Idempotente e determinístico: mesma fonte -> mesmos arquivos.
Requer Pillow (já instalado pelo workflow gerar-assets).
"""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

IMAGES_DIR = os.path.join("public", "assets", "images")
SOURCES = [
    os.path.join(IMAGES_DIR, "lobby_lunara.webp"),
    os.path.join(IMAGES_DIR, "darkoria_official_home_bg_1795430454058.jpg"),
    os.path.join(IMAGES_DIR, "darkoria_official_home_bg_1795430454058.webp"),
]
BACKGROUND = (9, 8, 14)  # #09080E, mesmo fundo do manifest


def center_square(image):
    width, height = image.size
    side = min(width, height)
    left = (width - side) // 2
    # Viés para cima: o rosto da personagem fica acima do centro.
    top = max(0, (height - side) // 3)
    return image.crop((left, top, left + side, top + side))


def main():
    try:
        from PIL import Image
    except ImportError:
        sys.exit("generate-pwa-icons: Pillow não instalado (pip install Pillow)")

    source = next((p for p in SOURCES if os.path.isfile(p)), None)
    if source is None:
        sys.exit("generate-pwa-icons: nenhuma arte fonte encontrada em "
                 + IMAGES_DIR)

    with Image.open(source) as raw:
        art = center_square(raw.convert("RGB"))

    for size in (192, 512):
        icon = art.resize((size, size), Image.LANCZOS)
        out = os.path.join(IMAGES_DIR, f"icon-{size}.png")
        icon.save(out, "PNG", optimize=True)
        print(f"gerado: {out} (fonte: {source})")

    # Maskable: arte dentro da zona segura central (~80%), fundo escuro.
    canvas = Image.new("RGB", (512, 512), BACKGROUND)
    inner = art.resize((410, 410), Image.LANCZOS)
    canvas.paste(inner, (51, 51))
    out = os.path.join(IMAGES_DIR, "icon-maskable-512.png")
    canvas.save(out, "PNG", optimize=True)
    print(f"gerado: {out} (fonte: {source})")


if __name__ == "__main__":
    main()
