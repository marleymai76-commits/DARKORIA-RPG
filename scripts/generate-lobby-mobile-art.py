#!/usr/bin/env python3
"""Gera variantes leves (640px) das artes do lobby para celular.

As cenas originais têm 864x1536 (~185 KB e ~5,1 MB de bitmap decodificado
cada). No celular, frontal + 4 ângulos por herói pesam na troca de
seleção e no giro. A variante `lobby_<...>_m.webp` (640x1138, q78) fica
em ~90 KB e ~2,8 MB de bitmap — metade do peso, mesma arte.

Idempotente: só (re)gera quando a origem é mais nova que a variante.
Rodado pelo apply-complete-assets.py dentro do workflow gerar-assets,
que commita os binários (eles não sobem pelo conector do GitHub).
"""

import glob
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMAGES_DIR = os.path.join(ROOT, "public", "assets", "images")
TARGET_WIDTH = 640
QUALITY = 78


def main():
    sources = sorted(
        p
        for p in glob.glob(os.path.join(IMAGES_DIR, "lobby_*.webp"))
        if not p.endswith("_m.webp")
    )
    if not sources:
        print("generate-lobby-mobile-art: nenhuma arte lobby_*.webp; nada a fazer")
        return
    generated = 0
    for src in sources:
        dst = src[: -len(".webp")] + "_m.webp"
        if os.path.isfile(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            continue
        with Image.open(src) as im:
            im = im.convert("RGB")
            if im.width > TARGET_WIDTH:
                height = round(im.height * TARGET_WIDTH / im.width)
                im = im.resize((TARGET_WIDTH, height), Image.LANCZOS)
            im.save(dst, "WEBP", quality=QUALITY, method=6)
        generated += 1
        print(f"gerado: {os.path.relpath(dst, ROOT)}")
    print(
        f"generate-lobby-mobile-art: {generated} variante(s) gerada(s), "
        f"{len(sources)} arte(s) do lobby no total."
    )


if __name__ == "__main__":
    sys.exit(main())
