#!/usr/bin/env python3
"""Gera os ícones PWA do DARKORIA a partir da arte do dragão.

Fonte principal (2026-12-25, escolha do dono: "Dragão no ícone"):
scripts/icon-dragao.webp.b64 — arte quadrada do dragão negro de olhos
vermelhos com círculo de invocação, cheia até a borda (sem moldura
branca). Viaja em base64 porque binários não sobem pelo conector do
GitHub; este script decodifica e gera os ícones no workflow
gerar-assets, que commita os PNGs na main.

Fallback, se o .b64 sumir: arte do lobby da Lunara / fundo oficial.
Saída (em public/assets/images/):
  - icon-192.png           (192x192, purpose any)
  - icon-512.png           (512x512, purpose any)
  - icon-maskable-512.png  (512x512, purpose maskable, margem segura)

Idempotente e determinístico: mesma fonte -> mesmos arquivos.
PNGs quantizados para 256 cores (paleta adaptativa), bem mais leves
que o truecolor sem perda visível no tamanho do ícone.
Requer Pillow (já instalado pelo workflow gerar-assets).
"""

import base64
import io
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

IMAGES_DIR = os.path.join("public", "assets", "images")
ICON_B64 = os.path.join("scripts", "icon-dragao.webp.b64")
FALLBACK_SOURCES = [
    os.path.join(IMAGES_DIR, "lobby_lunara.webp"),
    os.path.join(IMAGES_DIR, "darkoria_official_home_bg_1795430454058.jpg"),
    os.path.join(IMAGES_DIR, "darkoria_official_home_bg_1795430454058.webp"),
]
BACKGROUND = (9, 8, 14)  # #09080E, mesmo fundo do manifest


def center_square(image):
    width, height = image.size
    side = min(width, height)
    left = (width - side) // 2
    top = (height - side) // 2
    return image.crop((left, top, left + side, top + side))


def save_quantized(image, out):
    from PIL import Image

    image.quantize(colors=256, method=Image.MEDIANCUT).save(
        out, "PNG", optimize=True
    )


def load_art(Image):
    if os.path.isfile(ICON_B64):
        with open(ICON_B64, encoding="ascii") as fh:
            data = base64.b64decode("".join(fh.read().split()), validate=True)
        if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            sys.exit("generate-pwa-icons: icon-dragao.webp.b64 não é WebP válido")
        with Image.open(io.BytesIO(data)) as raw:
            return center_square(raw.convert("RGB")), ICON_B64
    source = next((p for p in FALLBACK_SOURCES if os.path.isfile(p)), None)
    if source is None:
        sys.exit("generate-pwa-icons: nenhuma arte fonte encontrada")
    with Image.open(source) as raw:
        return center_square(raw.convert("RGB")), source


def main():
    try:
        from PIL import Image
    except ImportError:
        sys.exit("generate-pwa-icons: Pillow não instalado (pip install Pillow)")

    art, source = load_art(Image)
    os.makedirs(IMAGES_DIR, exist_ok=True)

    for size in (192, 512):
        icon = art.resize((size, size), Image.LANCZOS)
        out = os.path.join(IMAGES_DIR, f"icon-{size}.png")
        save_quantized(icon, out)
        print(f"gerado: {out} (fonte: {source})")

    # Maskable: arte dentro da zona segura central (~80%), fundo escuro.
    canvas = Image.new("RGB", (512, 512), BACKGROUND)
    inner = art.resize((410, 410), Image.LANCZOS)
    canvas.paste(inner, (51, 51))
    out = os.path.join(IMAGES_DIR, "icon-maskable-512.png")
    save_quantized(canvas, out)
    print(f"gerado: {out} (fonte: {source})")


if __name__ == "__main__":
    main()
