#!/usr/bin/env python3
"""Instala as artes do giro 360° do lobby (12 ângulos por herói).

As artes pintadas novas (30°/120°/150°/costas dos dois lados, 2026-12-25)
não nascem de script e binários não sobem pelo conector do GitHub, então
elas viajam versionadas em base64 em scripts/lobby-360/*.b64 e este
script as decodifica para public/assets/images/ no workflow
gerar-assets, que commita os .webp junto do código. Inclui também
lobby_kael_e1.webp e lobby_ryker_d2.webp, que faltavam no repositório.

Idempotente: arquivo já idêntico não é reescrito.
"""

import base64
import glob
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "scripts", "lobby-360")
DST_DIR = os.path.join(ROOT, "public", "assets", "images")

os.makedirs(DST_DIR, exist_ok=True)
sources = sorted(glob.glob(os.path.join(SRC_DIR, "*.b64")))
if not sources:
    sys.exit("decode-lobby-360: ERRO: nenhum .b64 em scripts/lobby-360/")

installed = 0
for src in sources:
    name = os.path.basename(src)[: -len(".b64")]
    if not name.endswith(".webp"):
        sys.exit(f"decode-lobby-360: ERRO: nome inesperado {name}")
    with open(src, encoding="ascii") as fh:
        data = base64.b64decode("".join(fh.read().split()), validate=True)
    if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        sys.exit(f"decode-lobby-360: ERRO: {name} não é WebP válido")
    dst = os.path.join(DST_DIR, name)
    if os.path.isfile(dst):
        with open(dst, "rb") as fh:
            if fh.read() == data:
                continue
    with open(dst, "wb") as fh:
        fh.write(data)
    installed += 1
    print(f"instalado: public/assets/images/{name} ({len(data)} bytes)")

print(f"decode-lobby-360: {installed} arte(s) nova(s), {len(sources)} no pacote.")
