#!/usr/bin/env python3
"""Converte as imagens JPG do DARKORIA para WebP redimensionado.

Motivo: os retratos/fundos em `public/assets/images/` têm ~700 KB-1 MB cada
(JPG 1024x1024 ou 1376x768), mas são exibidos em cards de poucos centenas
de pixels ou como fundo de tela. Em WebP (qualidade 80) com o maior lado
limitado, cada imagem cai para ~60-120 KB (~90% menor) sem perda visível
no tamanho exibido.

Uso:
    pip install Pillow
    python3 scripts/convert-images-to-webp.py            # grava em public/assets/images/
    python3 scripts/convert-images-to-webp.py --output-dir /tmp/webp

Depois de gerar e commitar os .webp, troque as referências `.jpg` -> `.webp`
em src/data/heroes.ts, src/data/dragons.ts e src/components/HomeHallStage3D.tsx
(mantendo index.html/manifest no JPG, que é o formato esperado para
ícone/OG image), e só então remova os JPGs antigos de public/.

Regras de tamanho (maior lado):
    fundos/banners (*_bg_*, *_banner_*): 1376px (tela cheia, sem reduzir)
    retratos/figuras/ovos:               768px  (exibidos em cards)
"""

import argparse
import os
import sys

try:
    from PIL import Image
except ImportError:
    sys.exit("Pillow não instalado. Rode: pip install Pillow")

QUALITY = 80
BACKGROUND_MAX = 1376
PORTRAIT_MAX = 768

# (diretório de origem, glob simples) — o fundo do lobby ainda mora em src/
SOURCES = [
    os.path.join("public", "assets", "images"),
    os.path.join("src", "assets", "images"),
]
# Em src/assets/images só interessa o fundo do lobby; o resto é duplicata
# dos arquivos de public/ (limpeza tratada em PR separado).
SRC_ONLY_PREFIX = "darkoria_lobby_clean_bg"


def max_side_for(filename: str) -> int:
    if "_bg_" in filename or "_banner_" in filename:
        return BACKGROUND_MAX
    return PORTRAIT_MAX


def convert(src_path: str, out_path: str) -> tuple[int, int, tuple, tuple]:
    with Image.open(src_path) as im:
        im = im.convert("RGB")
        original_size = im.size
        limit = max_side_for(os.path.basename(src_path))
        im.thumbnail((limit, limit), Image.LANCZOS)
        im.save(out_path, "WEBP", quality=QUALITY, method=6)
        return os.path.getsize(src_path), os.path.getsize(out_path), original_size, im.size


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output-dir",
        default=os.path.join("public", "assets", "images"),
        help="pasta de destino dos .webp (padrão: public/assets/images)",
    )
    args = parser.parse_args()
    os.makedirs(args.output_dir, exist_ok=True)

    total_before = total_after = count = 0
    for source_dir in SOURCES:
        if not os.path.isdir(source_dir):
            continue
        for filename in sorted(os.listdir(source_dir)):
            if not filename.lower().endswith(".jpg"):
                continue
            if source_dir.startswith("src") and not filename.startswith(SRC_ONLY_PREFIX):
                continue
            out_name = os.path.splitext(filename)[0] + ".webp"
            before, after, size_before, size_after = convert(
                os.path.join(source_dir, filename),
                os.path.join(args.output_dir, out_name),
            )
            count += 1
            total_before += before
            total_after += after
            print(
                f"{filename}: {size_before[0]}x{size_before[1]} {before // 1024} KB"
                f" -> {out_name}: {size_after[0]}x{size_after[1]} {after // 1024} KB"
                f" (-{100 - after * 100 // before}%)"
            )

    if count:
        print(
            f"\n{count} imagens: {total_before / 1e6:.1f} MB -> {total_after / 1e6:.1f} MB"
            f" (-{100 - total_after * 100 // total_before}%)"
        )


if __name__ == "__main__":
    main()
