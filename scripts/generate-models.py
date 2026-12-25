#!/usr/bin/env python3
"""
Gerador procedural dos modelos .glb do DARKORIA (V5: dragões majestosos
com movimentos por raça; heróis/NPCs PBR realista).

Gera, de forma determinística e apenas com a stdlib do Python + numpy
(o binário GLB é escrito diretamente, sem trimesh/pygltflib):

  public/models/heroes/   kael, lunara, morvan, ryker, theron
  public/models/dragons/  {ignar,glacius,noxar,sylvara,aetherion}
                          + variantes _adulto e _ancestral (15 arquivos)
  public/models/npcs/     forja, mercador, missoes, zaap, guia, aliado

Contrato seguido (ver public/models/manifest.json):
  - frente voltada para +Z, +Y para cima, origem na base dos pés;
  - heróis/NPCs ~1,9 m, nós Hips/Spine2/Head/LeftHand/RightHand/
    LeftFoot/RightFoot e sockets weapon_r/weapon_l/shield_l/helm/cape/
    mount_seat; animações idle/walk/run/attack/skill/defend/hit/
    victory/death (NPCs: idle/walk/interact);
  - dragões ~1,6 m de altura, ~3,2 m de comprimento, ~3,6 m de
    envergadura, nós Spine/Neck1/Head/Jaw/WingL1/WingR1/Tail1/
    FrontLegL/FrontLegR/HindLegL/HindLegR e sockets
    dragonSaddleAnchor/breathEmitter; animações idle/walk/fly/glide/
    takeoff/land/attack/breath/sanctuary;
  - materiais PBR com texturas procedurais embutidas (baseColor,
    metallicRoughness e normal por tipo de material: pele, tecido,
    couro, metal, cabelo, escamas, membrana, madeira, osso, cristal),
    membrana das asas translúcida double-sided, acentos emissivos;
  - direção de arte (referência do usuário): armadura escura detalhada
    com acentos luminosos da cor de cada herói/elemento, proporções
    realistas, capa e armas imponentes.

Uso:
  python3 scripts/generate-models.py              # gera + valida + previews
  python3 scripts/generate-models.py --no-previews
  python3 scripts/generate-models.py --validate-only

Os previews PNG (projeção ortográfica 3/4, painter's algorithm) vão para
../previews em relação à raiz do projeto (fora do repositório do jogo).
Rodar de novo regenera arquivos byte a byte idênticos.

Publicação: os .glb gerados NÃO são commitados manualmente. O workflow
.github/workflows/gerar-assets.yml roda este script a cada push na main
que toque scripts/generate-models.py (ou os demais geradores) e commita
os binários resultantes. Merge de PR que só altera este script depende
desse disparo para os modelos novos chegarem ao jogo publicado; se o
workflow não disparar no merge, um push direto tocando este arquivo
re-dispara a geração.
"""

import argparse
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

# --------------------------------------------------------------------------
# Matemática básica (vetores, rotações em graus, quaternions)
# Convenção de Euler: R = Rx(x) @ Ry(y) @ Rz(z). Personagem olha para +Z,
# lado esquerdo em +X. Braço/perna pendurados estendem-se em -Y: girar em
# X negativo leva o membro para a frente; tronco (+Y) inclina p/ frente
# com X positivo.
# --------------------------------------------------------------------------

def rot_matrix(euler_deg):
    x, y, z = (math.radians(a) for a in euler_deg)
    cx, sx, cy, sy, cz, sz = (math.cos(x), math.sin(x), math.cos(y),
                              math.sin(y), math.cos(z), math.sin(z))
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], float)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], float)
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], float)
    return rx @ ry @ rz


def quat_from_matrix(m):
    """Matriz 3x3 de rotação -> quaternion (x, y, z, w)."""
    t = m[0, 0] + m[1, 1] + m[2, 2]
    if t > 0:
        s = math.sqrt(t + 1.0) * 2
        w, x, y, z = 0.25 * s, (m[2, 1] - m[1, 2]) / s, \
            (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        w, x, y, z = (m[2, 1] - m[1, 2]) / s, 0.25 * s, \
            (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        w, x, y, z = (m[0, 2] - m[2, 0]) / s, (m[0, 1] + m[1, 0]) / s, \
            0.25 * s, (m[1, 2] + m[2, 1]) / s
    else:
        s = math.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        w, x, y, z = (m[1, 0] - m[0, 1]) / s, (m[0, 2] + m[2, 0]) / s, \
            (m[1, 2] + m[2, 1]) / s, 0.25 * s
    q = np.array([x, y, z, w], float)
    return q / np.linalg.norm(q)


def quat_mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return np.array([
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ])


def quat_from_euler(euler_deg):
    return quat_from_matrix(rot_matrix(euler_deg))


def matrix_from_quat(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ], float)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c):
    return c * 12.92 if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


# --------------------------------------------------------------------------
# Geometria com UVs (V3: texturas PBR procedurais embutidas no GLB).
# Um "geo" é (pos Nx3, nor Nx3, uv Nx2, idx Mx3). Primitivas curvas têm
# normais suaves; faces planas (caixas, lâminas) mantêm normal da face.
# --------------------------------------------------------------------------

UV_SCALE = 1.35  # repetições de textura por metro (detalhe fino)


def _planar_uv(v, n):
    """UV planar pela projeção dominante da normal (caixas/lâminas)."""
    ax = int(np.argmax(np.abs(n)))
    a, b = [(1, 2), (0, 2), (0, 1)][ax]
    return (v[a] * UV_SCALE, v[b] * UV_SCALE)


def _faces_to_geo(faces):
    """faces: lista de listas de pontos (3 ou 4) em ordem anti-horária
    vista de fora. Triangula quads, normais planas e UV planar."""
    pos, nor, uv, idx = [], [], [], []
    for f in faces:
        p = [np.array(v, float) for v in f]
        n = np.cross(p[1] - p[0], p[2] - p[0])
        ln = np.linalg.norm(n)
        n = n / ln if ln > 1e-12 else np.array([0.0, 1.0, 0.0])
        base = len(pos)
        for v in p:
            pos.append(v)
            nor.append(n)
            uv.append(_planar_uv(v, n))
        if len(p) == 3:
            idx.append((base, base + 1, base + 2))
        else:
            idx.append((base, base + 1, base + 2))
            idx.append((base, base + 2, base + 3))
    return (np.array(pos, float), np.array(nor, float),
            np.array(uv, float), np.array(idx, np.int64))


def xf(geo, t=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    """Aplica escala -> rotação (graus) -> translação a um geo."""
    pos, nor, uv, idx = geo
    s = np.array(scale, float)
    r = rot_matrix(rot)
    pos2 = (pos * s) @ r.T + np.array(t, float)
    nor2 = (nor / s) @ r.T
    nor2 = nor2 / np.linalg.norm(nor2, axis=1, keepdims=True)
    return pos2, nor2, uv, idx


def box(w, h, d):
    """Caixa centrada na origem."""
    return tbox(w, d, w, d, h, centered=True)


def tbox(w0, d0, w1, d1, h, centered=False):
    """Caixa afunilada: base (w0,d0) em y=0, topo (w1,d1) em y=h
    (ou centrada em y se centered=True)."""
    y0, y1 = (-h / 2, h / 2) if centered else (0.0, h)
    b = [(-w0 / 2, y0, -d0 / 2), (w0 / 2, y0, -d0 / 2),
         (w0 / 2, y0, d0 / 2), (-w0 / 2, y0, d0 / 2)]
    t = [(-w1 / 2, y1, -d1 / 2), (w1 / 2, y1, -d1 / 2),
         (w1 / 2, y1, d1 / 2), (-w1 / 2, y1, d1 / 2)]
    faces = [t, [b[3], b[2], b[1], b[0]]]
    for i in range(4):
        j = (i + 1) % 4
        faces.append([b[i], b[j], t[j], t[i]])
    return _faces_to_geo(faces)


def cyl(r0, r1, h, seg=12, cap_top=True, cap_bottom=True):
    """Cilindro/cone de y=0 (raio r0) a y=h (raio r1), normais suaves
    nas laterais e planas nas tampas."""
    pos, nor, uv, idx = [], [], [], []

    def ring(r, y, ny, vcoord=0.0):
        base = len(pos)
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            pos.append((r * math.sin(a), y, r * math.cos(a)))
            n = np.array([h * math.sin(a), ny, h * math.cos(a)], float)
            nor.append(tuple(n / np.linalg.norm(n)))
            uv.append((i / seg * max(1.0, 2 * math.pi * r * UV_SCALE),
                       vcoord))
        return base

    b = ring(r0, 0.0, r0 - r1, 0.0)
    t = ring(r1, h, r0 - r1, h * UV_SCALE)
    for i in range(seg):
        idx.append((b + i, b + i + 1, t + i + 1))
        idx.append((b + i, t + i + 1, t + i))
    if cap_top and r1 > 1e-6:
        c = len(pos)
        pos.append((0, h, 0))
        nor.append((0, 1, 0))
        uv.append((0.5, 0.5))
        r = ring(r1, h, 0, h * UV_SCALE)
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            uv[r + i] = (0.5 + r1 * UV_SCALE * math.sin(a),
                         0.5 + r1 * UV_SCALE * math.cos(a))
        for i in range(seg):
            nor[r + i] = (0, 1, 0)
            idx.append((c, r + i, r + i + 1))
        nor[r + seg] = (0, 1, 0)
    if cap_bottom and r0 > 1e-6:
        c = len(pos)
        pos.append((0, 0, 0))
        nor.append((0, -1, 0))
        uv.append((0.5, 0.5))
        r = ring(r0, 0.0, 0, 0.0)
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            uv[r + i] = (0.5 + r0 * UV_SCALE * math.sin(a),
                         0.5 + r0 * UV_SCALE * math.cos(a))
        for i in range(seg):
            nor[r + i] = (0, -1, 0)
            idx.append((c, r + i + 1, r + i))
        nor[r + seg] = (0, -1, 0)
    return (np.array(pos, float), np.array(nor, float),
            np.array(uv, float), np.array(idx, np.int64))


def cone(r, h, seg=12):
    return cyl(r, 0.0001, h, seg=seg, cap_top=False)


def sphere(r, wseg=14, hseg=10):
    """Esfera low-poly centrada na origem, normais suaves."""
    pos, nor, uv, idx = [], [], [], []
    for j in range(hseg + 1):
        phi = math.pi * j / hseg
        for i in range(wseg + 1):
            th = 2 * math.pi * i / wseg
            p = (r * math.sin(phi) * math.sin(th), r * math.cos(phi),
                 r * math.sin(phi) * math.cos(th))
            pos.append(p)
            nor.append(tuple(np.array(p) / r))
            uv.append((i / wseg * max(1.0, 2 * math.pi * r * UV_SCALE),
                       j / hseg * max(1.0, math.pi * r * UV_SCALE)))
    row = wseg + 1
    for j in range(hseg):
        for i in range(wseg):
            a, b = j * row + i, j * row + i + 1
            c, d = (j + 1) * row + i + 1, (j + 1) * row + i
            # ordem anti-horária vista de fora (front-face no glTF/Three)
            if j == 0:
                idx.append((a, d, c))
            elif j == hseg - 1:
                idx.append((a, c, b))
            else:
                idx.append((a, c, b))
                idx.append((a, d, c))
    return (np.array(pos, float), np.array(nor, float),
            np.array(uv, float), np.array(idx, np.int64))


def blade(w, t, h):
    """Lâmina de seção losangular: base em y=0, ponta em y=h.
    w = meia-largura (X), t = meia-espessura (Z)."""
    def ring(s, y):
        return [(w * s, y, 0), (0, y, t * s), (-w * s, y, 0), (0, y, -t * s)]
    b, m = ring(1.0, 0.0), ring(0.72, h * 0.82)
    tip = (0, h, 0)
    faces = []
    for i in range(4):
        j = (i + 1) % 4
        faces.append([b[i], b[j], m[j], m[i]])
        faces.append([m[i], m[j], tip])
    return _faces_to_geo(faces)


def tri(p1, p2, p3):
    return _faces_to_geo([[p1, p2, p3]])


def quad(p1, p2, p3, p4):
    return _faces_to_geo([[p1, p2, p3, p4]])


def tube(points, radii, seg=8, cap_ends=True):
    """Tubo ao longo de uma polilinha com raio por ponto (chifres
    curvos, arco, halo...). Frames por transporte paralelo simples."""
    pts = [np.array(p, float) for p in points]
    rings = []
    normal = None
    for i, p in enumerate(pts):
        if i == 0:
            tang = pts[1] - pts[0]
        elif i == len(pts) - 1:
            tang = pts[-1] - pts[-2]
        else:
            tang = pts[i + 1] - pts[i - 1]
        tang = tang / np.linalg.norm(tang)
        if normal is None:
            ref = np.array([0.0, 0.0, 1.0])
            if abs(np.dot(ref, tang)) > 0.9:
                ref = np.array([1.0, 0.0, 0.0])
            normal = ref - tang * np.dot(ref, tang)
        else:
            normal = normal - tang * np.dot(normal, tang)
        normal = normal / np.linalg.norm(normal)
        binorm = np.cross(tang, normal)
        ring = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            off = (math.cos(a) * normal + math.sin(a) * binorm) * radii[i]
            ring.append(tuple(p + off))
        rings.append(ring)
    # normais suaves: direção radial a partir do eixo do tubo
    pos, nor, uv, idx = [], [], [], []
    dist = [0.0]
    for i in range(1, len(pts)):
        dist.append(dist[-1] + float(np.linalg.norm(pts[i] - pts[i - 1])))
    for i, ring in enumerate(rings):
        for k in range(seg + 1):
            v = np.array(ring[k % seg], float)
            n = v - pts[i]
            ln = np.linalg.norm(n)
            pos.append(tuple(v))
            nor.append(tuple(n / ln) if ln > 1e-9 else (0.0, 1.0, 0.0))
            uv.append((k / seg * max(1.0, 2 * math.pi * radii[i]
                                     * UV_SCALE), dist[i] * UV_SCALE))
    row = seg + 1
    for i in range(len(rings) - 1):
        for k in range(seg):
            a, b = i * row + k, i * row + k + 1
            c, d = (i + 1) * row + k + 1, (i + 1) * row + k
            idx.append((a, b, c))
            idx.append((a, c, d))
    if cap_ends:
        for end, flip in ((0, True), (-1, False)):
            c = len(pos)
            tang = pts[1] - pts[0] if end == 0 else pts[-1] - pts[-2]
            tang = tang / np.linalg.norm(tang)
            pos.append(tuple(pts[end]))
            nor.append(tuple(-tang if flip else tang))
            uv.append((0.5, 0.5))
            base = 0 if end == 0 else (len(rings) - 1) * row
            for k in range(seg):
                idx.append((c, base + k + 1, base + k) if flip
                           else (c, base + k, base + k + 1))
    return (np.array(pos, float), np.array(nor, float),
            np.array(uv, float), np.array(idx, np.int64))


def limb(r0, r1, length, seg=12):
    """Segmento de membro: cilindro da origem estendendo-se em -Y."""
    return xf(cyl(r1, r0, length, seg=seg), rot=(180, 0, 0))


def ellipsoid(rx, ry, rz):
    """Esfera unitária escalada (músculo, peitoral, crânio...)."""
    return xf(sphere(1.0, 13, 9), scale=(rx, ry, rz))


def ecyl(rx0, rz0, rx1, rz1, h, seg=16, cap_top=True, cap_bottom=True):
    """Cilindro elíptico afunilado de y=0 a y=h (tronco, pescoço...)."""
    return _ecyl(rx0, rz0, rx1, rz1, h, seg, cap_top, cap_bottom)


def _ecyl(rx0, rz0, rx1, rz1, h, seg, cap_top, cap_bottom):
    pos, nor, uv, idx = [], [], [], []
    def ring(rx, rz, y, vcoord=0.0):
        base = len(pos)
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            pos.append((rx * math.sin(a), y, rz * math.cos(a)))
            n = np.array([math.sin(a) / max(rx, 1e-6), (rz0 - rz1) / h,
                          math.cos(a) / max(rz, 1e-6)], float)
            nor.append(tuple(n / np.linalg.norm(n)))
            uv.append((i / seg * max(1.0, math.pi * (rx + rz) * UV_SCALE),
                       vcoord))
        return base
    b, t = ring(rx0, rz0, 0.0, 0.0), ring(rx1, rz1, h, h * UV_SCALE)
    for i in range(seg):
        idx.append((b + i, b + i + 1, t + i + 1))
        idx.append((b + i, t + i + 1, t + i))
    for cap, y, rx, rz, up in ((cap_top, h, rx1, rz1, 1),
                               (cap_bottom, 0.0, rx0, rz0, -1)):
        if not cap:
            continue
        c = len(pos); pos.append((0, y, 0)); nor.append((0, up, 0))
        uv.append((0.5, 0.5))
        r = ring(rx, rz, y, y * UV_SCALE)
        for i in range(seg + 1):
            a = 2 * math.pi * i / seg
            uv[r + i] = (0.5 + rx * UV_SCALE * math.sin(a),
                         0.5 + rz * UV_SCALE * math.cos(a))
        for i in range(seg):
            nor[r + i] = (0, up, 0)
            idx.append((c, r + i, r + i + 1) if up > 0
                       else (c, r + i + 1, r + i))
        nor[r + seg] = (0, up, 0)
    return (np.array(pos, float), np.array(nor, float),
            np.array(uv, float), np.array(idx, np.int64))


# --------------------------------------------------------------------------
# Cena: nós articulados + materiais + animações
# --------------------------------------------------------------------------

class Node:
    _counter = 0

    def __init__(self, name, t=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        self.name = name
        self.scale = float(scale)
        self.t = tuple(float(v) for v in t)
        self.rot = tuple(float(v) for v in rot)  # euler graus (repouso)
        self.children = []
        self.mesh = {}  # material -> [geo, ...]

    def add_child(self, node):
        self.children.append(node)
        return node

    def add(self, material, geo):
        self.mesh.setdefault(material, []).append(geo)
        return self


class Material:
    def __init__(self, color, rough=0.75, metal=0.0, emissive=None,
                 double=False, tex=None, alpha=1.0):
        self.color = color          # hex sRGB
        self.rough = rough
        self.metal = metal
        self.emissive = emissive    # hex sRGB ou None
        self.double = double
        self.tex = tex              # tipo de textura procedural (V3)
        self.alpha = alpha


class Model:
    def __init__(self, name):
        self.name = name
        self.root = Node("Root")
        self.materials = {}         # nome -> Material (ordem de inserção)
        self.animations = []        # (nome, [canais])
        # canal: (node_name, "rotation"|"translation", times, valores)
        # rotação: offsets euler em graus relativos ao repouso;
        # translação: offsets absolutos somados ao repouso.

    def mat(self, name, *args, **kw):
        if name not in self.materials:
            self.materials[name] = Material(*args, **kw)
        return name

    def find(self, name):
        stack = [self.root]
        while stack:
            n = stack.pop()
            if n.name == name:
                return n
            stack.extend(n.children)
        raise KeyError(name)

    def node_names(self):
        names, stack = [], [self.root]
        while stack:
            n = stack.pop()
            names.append(n.name)
            stack.extend(reversed(n.children))
        return names


def anim(model, name, channels):
    """channels: dict node_name -> ("rotation"|"translation",
    [(tempo, (x,y,z)), ...]). Loops devem fechar (1º == último)."""
    chans = []
    for node_name, (path, keys) in channels.items():
        times = [k[0] for k in keys]
        values = [k[1] for k in keys]
        chans.append((node_name, path, times, values))
    model.animations.append((name, chans))


def osc(times, amp, axis=0, phase=0.0, base=0.0):
    """Keyframes senoidais num eixo (0=x,1=y,2=z) para loops."""
    out = []
    dur = times[-1]
    for t in times:
        v = [0.0, 0.0, 0.0]
        v[axis] = base + amp * math.sin(2 * math.pi * t / dur + phase)
        out.append((t, tuple(v)))
    return out



# --------------------------------------------------------------------------
# Texturas PBR procedurais (V3): geradas deterministicamente com numpy e
# codificadas em JPEG/PNG via Pillow, embutidas no GLB.
# As texturas são "detalhe" em tons próximos do branco e a cor final vem
# do baseColorFactor — assim o mesmo conjunto serve a todas as paletas e
# variantes, e cada GLB só embute os tipos que usa.
# Mapas por tipo: baseColor (detalhe), metallicRoughness (G=rough,
# B=metal) e normal (relevo), conforme a especificação glTF.
# --------------------------------------------------------------------------

TEX_SIZE = 192


def _noise(rng, size, cells):
    """Ruído suave tileável: grade aleatória pequena, upsample bilinear
    com wrap (sem costura)."""
    g = rng.random((cells, cells)).astype(np.float32)
    idx = np.linspace(0, cells, size, endpoint=False)
    i0 = np.floor(idx).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = (idx - np.floor(idx)).astype(np.float32)
    top = g[np.ix_(i0, i0)] * (1 - f)[None, :] + g[np.ix_(i0, i1)] * f[None, :]
    bot = g[np.ix_(i1, i0)] * (1 - f)[None, :] + g[np.ix_(i1, i1)] * f[None, :]
    return top * (1 - f)[:, None] + bot * f[:, None]


def _fbm(rng, size, octaves=(4, 8, 16, 32, 64)):
    out, amp, total = np.zeros((size, size), np.float32), 1.0, 0.0
    for cells in octaves:
        out += amp * _noise(rng, size, cells)
        total += amp
        amp *= 0.55
    return out / total


def _height_to_normal(height, strength):
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    n = np.stack([-gx, gy, np.ones_like(height)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def _encode(img_array, fmt="JPEG", quality=82):
    import io
    from PIL import Image
    buf = io.BytesIO()
    Image.fromarray(img_array).save(buf, fmt, quality=quality)
    return buf.getvalue(), ("image/jpeg" if fmt == "JPEG" else "image/png")


def _scales_height(size):
    """Padrão de escamas sobrepostas (fileiras deslocadas) tileável."""
    rows, cols = 6, 6
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    rh, cw = size / rows, size / cols
    row = np.floor(yy / rh)
    x = (xx + (row % 2) * cw / 2) % size
    fx = (x % cw) / cw - 0.5
    fy = (yy % rh) / rh
    d = np.sqrt((fx * 1.35) ** 2 + ((fy - 0.05) * 0.95) ** 2)
    return np.clip(1.0 - d, 0, 1) ** 1.1


def _membrane_height(size, rng):
    """Veios radiais + ruído fino para membrana de asa."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    veins = np.abs(np.sin((xx / size) * math.pi * 7
                          + 1.6 * np.sin(yy / size * math.pi * 2)))
    veins = (1 - veins) ** 6
    return np.clip(0.35 * _fbm(rng, size, (8, 32)) + 0.85 * veins, 0, 1)


# tipo -> (rough base, metal, força do normal, tem alpha)
TEX_KINDS = {
    "skin":     dict(rough=0.55, metal=0.0, normal=0.55),
    "cloth":    dict(rough=0.92, metal=0.0, normal=0.8),
    "leather":  dict(rough=0.72, metal=0.0, normal=1.6),
    "metal":    dict(rough=0.34, metal=0.92, normal=1.1),
    "hair":     dict(rough=0.62, metal=0.0, normal=1.8),
    "scales":   dict(rough=0.42, metal=0.10, normal=1.9),
    "belly":    dict(rough=0.68, metal=0.0, normal=1.4),
    "membrane": dict(rough=0.50, metal=0.0, normal=0.9, alpha=True),
    "wood":     dict(rough=0.82, metal=0.0, normal=1.3),
    "bone":     dict(rough=0.5, metal=0.0, normal=0.9),
    "crystal":  dict(rough=0.22, metal=0.1, normal=1.0),
    "parchment": dict(rough=0.95, metal=0.0, normal=0.5),
}

_texture_cache = {}


def texture_set(kind):
    """Retorna dict base/mr/normal -> (bytes, mime). Determinístico."""
    if kind in _texture_cache:
        return _texture_cache[kind]
    cfg = TEX_KINDS[kind]
    size = TEX_SIZE
    rng = np.random.default_rng(abs(hash(("darkoria", kind))) % (2 ** 32)
                                if False else
                                sum((i + 7) * ord(c)
                                    for i, c in enumerate(kind)) * 7919)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    if kind == "scales":
        height = _scales_height(size)
        detail = 0.74 + 0.26 * height
        detail *= 0.88 + 0.24 * _fbm(rng, size, (8, 32, 64))
        rough = cfg["rough"] + 0.28 * (1 - height)
    elif kind == "membrane":
        height = _membrane_height(size, rng)
        detail = 0.62 + 0.38 * _fbm(rng, size, (4, 16, 64))
        detail *= 0.82 + 0.30 * height
        rough = cfg["rough"] + 0.25 * (1 - height)
    elif kind == "hair":
        strands = 0.5 + 0.5 * np.sin(xx * 2.4 + 9 * _noise(rng, size, 16))
        height = strands ** 1.5
        detail = 0.45 + 0.55 * height
        rough = cfg["rough"] + 0.3 * (1 - height)
    elif kind == "wood":
        rings = 0.5 + 0.5 * np.sin((xx / size) * math.pi * 22
                                   + 7 * _noise(rng, size, 8))
        height = rings
        detail = 0.58 + 0.42 * rings
        detail *= 0.9 + 0.2 * _fbm(rng, size, (16, 64))
        rough = cfg["rough"] + 0.15 * (1 - rings)
    elif kind == "cloth":
        weave = ((np.sin(xx * math.pi) > 0) ^ (np.sin(yy * math.pi) > 0))
        height = 0.5 + 0.5 * weave.astype(np.float32)
        height = 0.65 * height + 0.35 * _fbm(rng, size, (4, 16))
        detail = 0.82 + 0.18 * height
        detail *= 0.92 + 0.16 * _fbm(rng, size, (4, 32))
        rough = np.full((size, size), cfg["rough"], np.float32)
    elif kind == "leather":
        cells = _fbm(rng, size, (24, 48, 96))
        height = np.clip((cells - 0.32) * 2.2, 0, 1)
        detail = 0.66 + 0.34 * height
        detail *= 0.9 + 0.2 * _fbm(rng, size, (8, 64))
        rough = cfg["rough"] + 0.22 * (1 - height)
    elif kind == "metal":
        brushed = _noise(rng, size, 128)
        brushed = np.repeat(brushed[:1, :], size, axis=0) * 0.6 \
            + _fbm(rng, size, (8, 32)) * 0.4
        scratches = np.clip(_fbm(rng, size, (64, 128)) - 0.72, 0, 1) * 3
        height = 0.55 + 0.3 * brushed - 0.35 * scratches
        detail = 0.78 + 0.22 * brushed - 0.25 * scratches
        detail *= 0.94 + 0.12 * _fbm(rng, size, (4, 16))
        rough = cfg["rough"] + 0.30 * scratches + 0.14 * _fbm(rng, size,
                                                              (8, 32))
    elif kind == "belly":
        bands = 0.5 + 0.5 * np.sin((yy / size) * math.pi * 16)
        height = bands ** 1.3
        detail = 0.72 + 0.28 * height
        detail *= 0.92 + 0.16 * _fbm(rng, size, (16, 64))
        rough = cfg["rough"] + 0.2 * (1 - height)
    elif kind == "skin":
        pores = _fbm(rng, size, (48, 96, 128))
        height = pores
        detail = 0.90 + 0.10 * pores
        detail *= 0.97 + 0.06 * _fbm(rng, size, (4, 16))
        rough = cfg["rough"] + 0.18 * pores
    elif kind == "crystal":
        facets = _fbm(rng, size, (6, 12))
        height = np.clip((facets - 0.3) * 1.8, 0, 1)
        detail = 0.7 + 0.3 * height
        rough = cfg["rough"] + 0.2 * (1 - height)
    else:  # bone, parchment
        height = _fbm(rng, size, (8, 32, 64))
        detail = 0.84 + 0.16 * height
        rough = np.full((size, size), cfg["rough"], np.float32)
    detail = np.clip(detail, 0.05, 1.0)
    base_rgb = np.repeat((detail * 255).astype(np.uint8)[..., None], 3, 2)
    if cfg.get("alpha"):
        alpha = (np.clip(0.55 + 0.45 * height, 0, 1) * 255).astype(np.uint8)
        base = _encode(np.dstack([base_rgb, alpha]), "PNG")
    else:
        base = _encode(base_rgb, "JPEG", 84)
    mr = np.zeros((size, size, 3), np.uint8)
    mr[..., 1] = (np.clip(rough, 0.03, 1) * 255).astype(np.uint8)
    mr[..., 2] = int(cfg["metal"] * 255)
    normal = _height_to_normal(height.astype(np.float32), cfg["normal"])
    out = {"base": base, "mr": _encode(mr, "JPEG", 84),
           "normal": _encode(normal, "JPEG", 88)}
    _texture_cache[kind] = out
    return out

# --------------------------------------------------------------------------
# Escritor GLB (glTF 2.0 binário) — determinístico
# --------------------------------------------------------------------------

def _merge_geos(geos):
    """Concatena geos soldando vértices com mesma posição+normal
    (reduz bastante o tamanho; ordem determinística)."""
    pos, nor, uv, idx = [], [], [], []
    seen = {}
    for p, n, u, faces in geos:
        remap = []
        for v, nv, tv in zip(p, n, u):
            key = (tuple(np.round(v, 6)), tuple(np.round(nv, 6)),
                   tuple(np.round(tv, 5)))
            if key not in seen:
                seen[key] = len(pos)
                pos.append(v)
                nor.append(nv)
                uv.append(tv)
            remap.append(seen[key])
        remap = np.array(remap, np.int64)
        idx.append(remap[faces])
    return (np.array(pos, float), np.array(nor, float),
            np.array(uv, float), np.array(idx, np.int64)
            if False else np.vstack(idx))


def write_glb(model, path):
    # Achata a árvore em ordem estável (DFS).
    nodes = []

    def visit(node, parent_idx):
        idx = len(nodes)
        nodes.append((node, parent_idx))
        child_idx = [visit(c, idx) for c in node.children]
        nodes[idx] = (node, parent_idx, child_idx)
        return idx

    visit(model.root, -1)
    name_to_idx = {n.name: i for i, (n, _, _) in enumerate(nodes)}
    mat_names = list(model.materials.keys())
    mat_to_idx = {m: i for i, m in enumerate(mat_names)}

    buf = bytearray()
    buffer_views, accessors = [], []

    def add_accessor(data, comp_type, acc_type, minmax=False,
                     normalized=False):
        raw = data.tobytes()
        while len(buf) % 4:
            buf.append(0)
        offset = len(buf)
        buf.extend(raw)
        buffer_views.append({"buffer": 0, "byteOffset": offset,
                             "byteLength": len(raw)})
        acc = {"bufferView": len(buffer_views) - 1,
               "componentType": comp_type, "count": int(len(data)),
               "type": acc_type}
        if normalized:
            acc["normalized"] = True
        if minmax:
            acc["min"] = [float(v) for v in np.atleast_1d(np.min(data, axis=0))]
            acc["max"] = [float(v) for v in np.atleast_1d(np.max(data, axis=0))]
        accessors.append(acc)
        return len(accessors) - 1

    meshes = []
    node_mesh = {}
    for i, (node, _, _) in enumerate(nodes):
        if not node.mesh:
            continue
        prims = []
        for mat_name in mat_names:  # ordem estável de materiais
            if mat_name not in node.mesh:
                continue
            pos, nor, uv, idx = _merge_geos(node.mesh[mat_name])
            pos32 = pos.astype(np.float32)
            # normal int16 normalizada (padrão glTF): -37% nos vértices
            nor16 = np.clip(np.round(nor * 32767), -32767,
                            32767).astype(np.int16)
            uv32 = uv.astype(np.float32)
            flat = idx.reshape(-1)
            if len(pos) > 65535:
                idx_data, idx_type = flat.astype(np.uint32), 5125
            else:
                idx_data, idx_type = flat.astype(np.uint16), 5123
            prims.append({
                "attributes": {
                    "POSITION": add_accessor(pos32, 5126, "VEC3", True),
                    "NORMAL": add_accessor(nor16, 5122, "VEC3", normalized=True),
                    "TEXCOORD_0": add_accessor(uv32, 5126, "VEC2"),
                },
                "indices": add_accessor(idx_data, idx_type, "SCALAR"),
                "material": mat_to_idx[mat_name],
                "mode": 4,
            })
        node_mesh[i] = len(meshes)
        meshes.append({"name": node.name, "primitives": prims})

    # Texturas embutidas (compartilhadas entre materiais do mesmo tipo)
    images, textures, tex_index = [], [], {}

    def add_texture(kind, slot):
        key = (kind, slot)
        if key in tex_index:
            return tex_index[key]
        data, mime = texture_set(kind)[slot]
        while len(buf) % 4:
            buf.append(0)
        offset = len(buf)
        buf.extend(data)
        buffer_views.append({"buffer": 0, "byteOffset": offset,
                             "byteLength": len(data)})
        images.append({"bufferView": len(buffer_views) - 1,
                       "mimeType": mime, "name": f"{kind}_{slot}"})
        textures.append({"source": len(images) - 1, "sampler": 0})
        tex_index[key] = len(textures) - 1
        return tex_index[key]

    materials = []
    for mat_name in mat_names:
        m = model.materials[mat_name]
        rgb = [srgb_to_linear(c) for c in hex_rgb(m.color)]
        pbr = {
            "baseColorFactor": rgb + [m.alpha],
            "roughnessFactor": 1.0 if m.tex else m.rough,
            "metallicFactor": 1.0 if m.tex else m.metal,
        }
        entry = {"name": mat_name, "pbrMetallicRoughness": pbr}
        if m.tex:
            pbr["baseColorTexture"] = {"index": add_texture(m.tex, "base")}
            pbr["metallicRoughnessTexture"] = {
                "index": add_texture(m.tex, "mr")}
            entry["normalTexture"] = {"index": add_texture(m.tex, "normal"),
                                      "scale": 1.0}
        if m.alpha < 1.0:
            entry["alphaMode"] = "BLEND"
        if m.emissive:
            entry["emissiveFactor"] = [0.62 * srgb_to_linear(c)
                                       for c in hex_rgb(m.emissive)]
        if m.double:
            entry["doubleSided"] = True
        materials.append(entry)

    gltf_nodes = []
    for i, (node, _, children) in enumerate(nodes):
        entry = {"name": node.name}
        if any(abs(v) > 1e-9 for v in node.t):
            entry["translation"] = list(node.t)
        q = quat_from_euler(node.rot)
        if np.max(np.abs(q - np.array([0, 0, 0, 1.0]))) > 1e-9:
            entry["rotation"] = [float(v) for v in q]
        if abs(node.scale - 1.0) > 1e-9:
            entry["scale"] = [node.scale] * 3
        if children:
            entry["children"] = children
        if i in node_mesh:
            entry["mesh"] = node_mesh[i]
        gltf_nodes.append(entry)

    animations = []
    for anim_name, channels in model.animations:
        samplers, chans = [], []
        for node_name, chan_path, times, values in channels:
            node = nodes[name_to_idx[node_name]][0]
            t_acc = add_accessor(np.array(times, np.float32), 5126,
                                 "SCALAR", True)
            if chan_path == "rotation":
                q_rest = quat_from_euler(node.rot)
                quats = np.array(
                    [quat_mul(q_rest, quat_from_euler(v)) for v in values],
                    np.float32)
                v_acc = add_accessor(quats, 5126, "VEC4")
            else:
                base = np.array(node.t, float)
                trans = np.array([base + np.array(v) for v in values],
                                 np.float32)
                v_acc = add_accessor(trans, 5126, "VEC3")
            samplers.append({"input": t_acc, "output": v_acc,
                             "interpolation": "LINEAR"})
            chans.append({"sampler": len(samplers) - 1,
                          "target": {"node": name_to_idx[node_name],
                                     "path": chan_path}})
        animations.append({"name": anim_name, "samplers": samplers,
                           "channels": chans})

    gltf = {
        "asset": {"version": "2.0",
                  "generator": "DARKORIA generate-models.py (procedural)"},
        "scene": 0,
        "scenes": [{"name": model.name, "nodes": [0]}],
        "nodes": gltf_nodes,
        "meshes": meshes,
        "materials": materials,
        "images": images,
        "textures": textures,
        "samplers": [{"magFilter": 9729, "minFilter": 9987,
                      "wrapS": 10497, "wrapT": 10497}],
        "animations": animations,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(buf)}],
    }
    json_bytes = json.dumps(gltf, sort_keys=True,
                            separators=(",", ":")).encode()
    while len(json_bytes) % 4:
        json_bytes += b" "
    while len(buf) % 4:
        buf.append(0)
    total = 12 + 8 + len(json_bytes) + 8 + len(buf)
    out = bytearray()
    out += struct.pack("<III", 0x46546C67, 2, total)       # "glTF", v2
    out += struct.pack("<II", len(json_bytes), 0x4E4F534A)  # JSON
    out += json_bytes
    out += struct.pack("<II", len(buf), 0x004E4942)         # BIN\0
    out += buf
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(bytes(out))
    return len(out)


# --------------------------------------------------------------------------
# Humanoides (heróis e NPCs): hierarquia articulada + sockets
# Root > Hips > Spine > Spine2 > Head; braços ombro/antebraço/mão;
# pernas coxa/canela/pé. Altura total ~1,89 m.
# --------------------------------------------------------------------------

def build_humanoid(name, pal, bulk=1.0, cape=None, hood=None, hair=None,
                   robe=None, pauldrons=1.0, skirt=False, emblem=False,
                   beard=None):
    """pal: dict com skin/primary/secondary/accent/dark/metal/emissive.

    V2: formas orgânicas — tronco elíptico afunilado (cintura < peito),
    músculos/juntas arredondadas, rosto visível (cabelo/capuz não cobrem
    a face), armadura em camadas e capa segmentada com caimento.
    Mesmos nós, sockets, alturas e animações da V1.
    """
    m = Model(name)
    b = min(1.30, bulk * 1.10)  # V4: silhueta heroica, sem membros finos
    m.mat("skin", pal["skin"], tex="skin")
    # V4: metalness moderado + roughness menor p/ a armadura escura
    # não virar silhueta preta na iluminação avermelhada do lobby.
    m.mat("primary", pal["primary"], tex="metal", rough=0.42, metal=0.55)
    m.mat("secondary", pal["secondary"], tex="leather", rough=0.58, metal=0.18)
    m.mat("accent", pal["accent"], tex="metal", rough=0.38, metal=0.6)
    m.mat("dark", pal["dark"], tex="leather", rough=0.62, metal=0.12)
    m.mat("metal", pal["metal"], tex="metal", rough=0.32, metal=0.75)
    m.mat("emissive", pal["emissive"], tex="crystal",
          emissive=pal["emissive"])
    m.mat("eye_white", "#F5F0E8", rough=0.18)
    m.mat("iris", pal.get("iris", "#3B2416"), rough=0.15,
          emissive=pal["emissive"] if pal.get("glow_eyes") else None)
    m.mat("lips", pal.get("lips", "#9A5B4F"), tex="skin")
    if cape:
        m.mat("cape", cape, tex="cloth", double=True)
    if hood:
        m.mat("hood", hood, tex="cloth")
    if hair:
        m.mat("hair", hair, tex="hair")
    if robe:
        m.mat("robe", robe, tex="cloth")
    if beard:
        m.mat("beard", beard, tex="hair")

    # --- quadril e cintura -------------------------------------------------
    hips = m.root.add_child(Node("Hips", t=(0, 0.95, 0)))
    hips.add("secondary", xf(ellipsoid(0.165 * b, 0.125, 0.115),
                             t=(0, -0.045, 0)))
    hips.add("dark", xf(ecyl(0.175 * b, 0.125, 0.165 * b, 0.118, 0.075),
                        t=(0, 0.015, 0)))                      # cinto
    hips.add("metal", xf(ellipsoid(0.036, 0.028, 0.016), t=(0, 0.052, 0.118)))
    hips.add("emissive", xf(ellipsoid(0.014, 0.014, 0.010), t=(0, 0.052, 0.130)))
    for s in (1, -1):                                          # bolsinhas
        hips.add("dark", xf(ellipsoid(0.045, 0.06, 0.04),
                            t=(s * 0.175 * b, -0.02, 0.03)))
    hips.add_child(Node("mount_seat", t=(0, 0.10, 0)))
    if skirt:  # saiote de placas sobrepostas, não cone único
        for i, (y, r) in enumerate(((-0.05, 0.185), (-0.125, 0.21),
                                    (-0.20, 0.235))):
            hips.add("primary" if i < 2 else "secondary",
                     xf(ecyl(r * b, r * 0.82, (r - 0.035) * b,
                             (r - 0.035) * 0.82, 0.11, cap_bottom=False),
                        t=(0, y - 0.05, 0)))
        hips.add("emissive", xf(ecyl(0.238 * b, 0.198, 0.238 * b, 0.198, 0.014,
                                     cap_top=False, cap_bottom=False),
                                t=(0, -0.245, 0)))
    if robe:  # manto com bainha ondulada em segmentos
        hips.add("robe", xf(ecyl(0.34, 0.29, 0.185, 0.155, 0.92,
                                 cap_bottom=False), t=(0, -0.93, 0)))
        for i in range(10):
            a = 2 * math.pi * i / 10
            hips.add("robe", xf(ellipsoid(0.075, 0.09, 0.06),
                                t=(0.315 * math.sin(a), -0.92,
                                   0.27 * math.cos(a))))
        hips.add("accent", xf(ecyl(0.345, 0.295, 0.335, 0.287, 0.05,
                                   cap_top=False, cap_bottom=False),
                              t=(0, -0.90, 0)))

    # --- tronco: cintura estreita, peito largo, peitoral arredondado ------
    spine = hips.add_child(Node("Spine", t=(0, 0.14, 0)))
    spine.add("secondary", xf(ecyl(0.158 * b, 0.106, 0.172 * b, 0.112, 0.34), t=(0, -0.12, 0)))
    spine2 = spine.add_child(Node("Spine2", t=(0, 0.20, 0)))
    spine2.add("primary", xf(ecyl(0.166 * b, 0.110, 0.202 * b, 0.126, 0.34),
                             t=(0, -0.04, 0)))
    # couraça frontal contínua (V4): peito largo afunilando p/ cintura,
    # sem faixas horizontais que liam como costelas no lobby.
    spine2.add("primary", xf(ellipsoid(0.162 * b, 0.235, 0.072),
                             t=(0, 0.10, 0.062)))
    for s in (1, -1):                                          # peitorais
        spine2.add("primary", xf(ellipsoid(0.092 * b, 0.095, 0.045),
                                 t=(s * 0.082 * b, 0.185, 0.098)))
    spine2.add("accent", xf(ellipsoid(0.016, 0.20, 0.020),
                            t=(0, 0.08, 0.128)))              # crista central
    spine2.add("dark", xf(ecyl(0.185 * b, 0.118, 0.205 * b, 0.128, 0.05,
                               cap_bottom=False), t=(0, 0.26, 0)))  # gola
    spine2.add("emissive", xf(ecyl(0.207 * b, 0.130, 0.207 * b, 0.130, 0.012,
                                   cap_top=False, cap_bottom=False),
                              t=(0, 0.295, 0)))  # fio luminoso da gola
    spine2.add("dark", xf(ellipsoid(0.16 * b, 0.05, 0.10),
                          t=(0, 0.315, -0.01)))               # trapézio
    # abdômen liso sob a couraça (sem placas segmentadas)
    spine.add("primary", xf(ellipsoid(0.135 * b, 0.13, 0.055),
                            t=(0, 0.10, 0.062)))
    if emblem:
        spine2.add("emissive", xf(ellipsoid(0.022, 0.045, 0.014),
                                  t=(0, 0.15, 0.135)))
    cape_sock = spine2.add_child(Node("cape", t=(0, 0.26, -0.145)))
    if cape:  # capa em 4 faixas com caimento e ponta recortada
        rows = [(0.03, 0.24 * b, 0.0), (-0.28, 0.29 * b, -0.10),
                (-0.58, 0.33 * b, -0.17), (-0.88, 0.36 * b, -0.21),
                (-1.08, 0.34 * b, -0.23)]
        cols = (-1.0, -0.5, 0.0, 0.5, 1.0)
        def cape_pt(r, c):
            y, hw, z = rows[r]
            wave = -0.035 * (1 - c * c) - 0.02 * abs(c)
            tip = -0.07 * (1 - abs(c)) if r == len(rows) - 1 else 0.0
            return (c * hw, y + tip, z + wave)
        for r in range(len(rows) - 1):
            for ci in range(len(cols) - 1):
                cape_sock.add("cape", quad(cape_pt(r, cols[ci]),
                                           cape_pt(r, cols[ci + 1]),
                                           cape_pt(r + 1, cols[ci + 1]),
                                           cape_pt(r + 1, cols[ci])))
        for s in (1, -1):                                      # fechos
            cape_sock.add("accent", xf(sphere(0.032, 14, 10),
                                       t=(s * 0.19 * b, 0.045, 0.06)))

    # --- cabeça e rosto -----------------------------------------------------
    head = spine2.add_child(Node("Head", t=(0, 0.34, 0)))
    head.add("skin", xf(cyl(0.064, 0.070, 0.15, seg=10), t=(0, -0.06, 0)))
    head.add("skin", xf(ellipsoid(0.126, 0.152, 0.132), t=(0, 0.14, 0.005)))
    head.add("skin", xf(ellipsoid(0.096, 0.086, 0.098), t=(0, 0.055, 0.032)))
    head.add("skin", xf(ellipsoid(0.064, 0.052, 0.058), t=(0, 0.008, 0.062)))
    # nariz com ponte, ponta e narinas
    head.add("skin", xf(ellipsoid(0.013, 0.038, 0.022), t=(0, 0.132, 0.118),
                        rot=(18, 0, 0)))
    head.add("skin", xf(ellipsoid(0.019, 0.015, 0.018), t=(0, 0.090, 0.134)))
    for s in (1, -1):
        head.add("skin", xf(ellipsoid(0.026, 0.018, 0.016),
                            t=(s * 0.068, 0.105, 0.090)))     # maçãs do rosto
        head.add("skin", xf(ellipsoid(0.028, 0.042, 0.028),
                            t=(s * 0.084, 0.035, 0.032)))      # mandíbula
        # olho: branco, íris, pupila e brilho
        head.add("eye_white", xf(ellipsoid(0.018, 0.012, 0.011),
                                 t=(s * 0.049, 0.162, 0.122)))
        head.add("iris", xf(ellipsoid(0.009, 0.009, 0.007),
                            t=(s * 0.049, 0.162, 0.134)))
        head.add("dark", xf(ellipsoid(0.0055, 0.0055, 0.005),
                            t=(s * 0.049, 0.162, 0.141)))
        head.add("eye_white", xf(sphere(0.0035, 14, 10),
                                 t=(s * 0.045, 0.170, 0.143)))
        # pálpebra superior e sobrancelha volumétrica
        head.add("skin", xf(ellipsoid(0.024, 0.008, 0.012),
                            t=(s * 0.049, 0.177, 0.121), rot=(0, s * 10, 0)))
        head.add("dark", xf(ellipsoid(0.026, 0.007, 0.010),
                            t=(s * 0.051, 0.197, 0.123),
                            rot=(0, s * 12, -s * 10)))
        head.add("skin", xf(ellipsoid(0.016, 0.034, 0.026),
                            t=(s * 0.124, 0.135, 0.0)))        # orelhas
        head.add("skin", xf(ellipsoid(0.008, 0.018, 0.012),
                            t=(s * 0.132, 0.135, 0.004)))
    # lábios
    head.add("lips", xf(ellipsoid(0.026, 0.008, 0.012), t=(0, 0.064, 0.121)))
    head.add("lips", xf(ellipsoid(0.022, 0.009, 0.012), t=(0, 0.049, 0.119)))
    head.add_child(Node("helm", t=(0, 0.14, 0)))
    if hair:  # calota atrás/topo + mechas laterais, rosto livre
        head.add("hair", xf(ellipsoid(0.133, 0.132, 0.135),
                            t=(0, 0.20, -0.048)))
        for s in (1, -1):
            head.add("hair", xf(ellipsoid(0.036, 0.13, 0.055),
                                t=(s * 0.122, 0.10, -0.02)))
            # mecha longa caindo sobre o ombro/peito (visível de frente)
            head.add("hair", tube(
                [(s * 0.115, 0.22, 0.03), (s * 0.135, 0.02, 0.055),
                 (s * 0.125, -0.22, 0.075), (s * 0.105, -0.40, 0.085)],
                [0.034, 0.038, 0.030, 0.014], seg=8))
        head.add("hair", xf(ellipsoid(0.115, 0.052, 0.058),
                            t=(0, 0.268, 0.052)))              # franja
        for i in range(9):  # mechas volumétricas sobre a calota
            a = -1.15 + 0.29 * i
            pts = [(0.085 * math.sin(a), 0.265, 0.055 * math.cos(a) - 0.01),
                   (0.115 * math.sin(a), 0.20, 0.085 * math.cos(a) - 0.03),
                   (0.118 * math.sin(a), 0.10, 0.075 * math.cos(a) - 0.045)]
            head.add("hair", tube(pts, [0.016, 0.020, 0.012], seg=8))
    if hood:  # aro ao redor do rosto + casca atrás, sem cobrir a face
        ring = [(0.125 * math.sin(2 * math.pi * i / 20),
                 0.14 + 0.145 * math.cos(2 * math.pi * i / 20), 0.045)
                for i in range(21)]
        head.add("hood", tube(ring, [0.030] * 21, seg=8, cap_ends=False))
        head.add("hood", xf(ellipsoid(0.135, 0.155, 0.13),
                            t=(0, 0.16, -0.075)))
        head.add("hood", xf(cone(0.075, 0.26, seg=8), t=(0, 0.16, -0.13),
                            rot=(-58, 0, 0)))
        spine2.add("hood", xf(ecyl(0.24 * b, 0.19, 0.165 * b, 0.135, 0.18,
                                   cap_bottom=False), t=(0, 0.17, -0.01)))
    if beard:
        head.add("beard", xf(ellipsoid(0.085, 0.16, 0.07),
                             t=(0, -0.02, 0.065)))
        head.add("beard", xf(cone(0.055, 0.22, seg=8), t=(0, -0.20, 0.07),
                             rot=(180, 0, 0)))
        for i in range(7):
            dx = -0.045 + 0.015 * i
            head.add("beard", tube([(dx, 0.02, 0.115), (dx * 1.2, -0.12, 0.10),
                                    (dx * 0.7, -0.26, 0.07)],
                                   [0.013, 0.015, 0.006], seg=8))

    # --- braços: ombro em camadas, bíceps, antebraço com braçal -----------
    for side, s in (("Left", 1), ("Right", -1)):
        arm = spine2.add_child(Node(f"{side}Arm",
                                    t=(s * 0.242 * b, 0.235, 0),
                                    rot=(-3, 0, s * 8)))
        arm.add("primary", limb(0.092 * b, 0.066 * b, 0.30))
        arm.add("primary", xf(ellipsoid(0.088 * b, 0.13, 0.088 * b),
                              t=(s * 0.012, -0.12, 0.01)))    # bíceps
        pauldron_mat = "metal" if pauldrons > 1.15 else "primary"
        for i, (dy, sc) in enumerate(((0.035, 1.0), (-0.030, 0.90))):
            arm.add(pauldron_mat if i == 0 else "secondary",
                    xf(ellipsoid(0.088 * b * pauldrons * sc,
                                  0.062 * pauldrons * sc,
                                  0.092 * b * pauldrons * sc),
                       t=(s * (0.025 + 0.012 * i), dy, 0)))
        arm.add("emissive", xf(sphere(0.014, 12, 9),
                               t=(s * 0.085 * b * pauldrons, 0.055, 0.055)))
        fore = arm.add_child(Node(f"{side}ForeArm", t=(0, -0.30, 0),
                                  rot=(-8, 0, 0)))
        fore.add("primary", xf(sphere(0.064 * b, 14, 10), t=(0, -0.01, 0)))
        fore.add("primary", limb(0.072 * b, 0.052 * b, 0.27))
        fore.add("metal", xf(ecyl(0.058 * b, 0.058 * b, 0.070 * b,
                                  0.070 * b, 0.16, cap_bottom=False),
                             t=(0, -0.25, 0), rot=(180, 0, 0)))  # braçal
        fore.add("accent", xf(cyl(0.054 * b, 0.054 * b, 0.025, seg=8,
                                  cap_top=False, cap_bottom=False),
                              t=(0, -0.245, 0)))
        hand = fore.add_child(Node(f"{side}Hand", t=(0, -0.27, 0)))
        hand.add("skin", xf(ellipsoid(0.047, 0.075, 0.038),
                            t=(0, -0.045, 0.005)))
        for fi in range(4):                                    # dedos
            hand.add("skin", xf(cyl(0.0095, 0.008, 0.055, seg=8),
                                t=(-0.027 + 0.018 * fi, -0.135, 0.012),
                                rot=(180, 0, 0)))
        hand.add("skin", xf(cyl(0.010, 0.0085, 0.05, seg=8),
                            t=(-s * 0.042, -0.075, 0.02),
                            rot=(165, 0, s * 35)))             # polegar
        hand.add_child(Node("weapon_l" if side == "Left" else "weapon_r",
                            t=(0, -0.055, 0.01)))
        if side == "Left":
            fore.add_child(Node("shield_l", t=(0.03, -0.17, 0.075)))

    # --- pernas: coxa musculosa, joelho, canela, bota com ponta -----------
    for side, s in (("Left", 1), ("Right", -1)):
        thigh = hips.add_child(Node(f"{side}UpLeg", t=(s * 0.105 * b, -0.06, 0)))
        thigh.add("primary", limb(0.118 * b, 0.078 * b, 0.44))
        thigh.add("primary", xf(ellipsoid(0.098 * b, 0.19, 0.102 * b),
                                  t=(0, -0.16, 0.02)))
        shin = thigh.add_child(Node(f"{side}Leg", t=(0, -0.44, 0)))
        shin.add("primary", xf(ellipsoid(0.058 * b, 0.058, 0.045),
                               t=(0, -0.015, 0.032)))          # joelheira
        shin.add("dark", limb(0.084 * b, 0.056 * b, 0.37))
        shin.add("dark", xf(ellipsoid(0.070 * b, 0.14, 0.078),
                            t=(0, -0.13, -0.02)))              # panturrilha
        shin.add("primary", xf(ellipsoid(0.052 * b, 0.14, 0.026),
                               t=(0, -0.19, 0.048)))          # greva
        shin.add("emissive", xf(box(0.008, 0.16, 0.008),
                                t=(0, -0.19, 0.072)))
        foot = shin.add_child(Node(f"{side}Foot", t=(0, -0.37, 0)))
        foot.add("dark", xf(ellipsoid(0.058, 0.045, 0.13),
                            t=(0, -0.045, 0.045)))
        foot.add("dark", xf(cone(0.045, 0.11, seg=8),
                            t=(0, -0.055, 0.16), rot=(96, 0, 0),
                            scale=(1.15, 1, 0.75)))            # ponta da bota
        foot.add("accent", xf(box(0.10, 0.022, 0.05), t=(0, -0.075, 0.13)))
    return m


def _keys(*pairs):
    return list(pairs)


def add_humanoid_anims(m, npc=False):
    T5 = [0, 0.25, 0.5, 0.75, 1.0]
    # idle: respiração e balanço leve (loop)
    anim(m, "idle", {
        "Spine2": ("rotation", osc([t * 2.6 for t in T5], 1.8, 0, -math.pi / 2, 1.8)),
        "Head": ("rotation", osc([t * 2.6 for t in T5], 6, 1)),
        "LeftArm": ("rotation", osc([t * 2.6 for t in T5], 2.5, 2, -math.pi / 2, 2.5)),
        "RightArm": ("rotation", osc([t * 2.6 for t in T5], -2.5, 2, -math.pi / 2, -2.5)),
        "Hips": ("translation", osc([t * 2.6 for t in T5], 0.008, 1, -math.pi / 2, 0.008)),
    })
    # walk: pernas/braços alternados (loop)
    def gait(dur, leg_amp, knee, arm_amp, fore_bend, lean, bob):
        t = [x * dur for x in T5]
        return {
            "LeftUpLeg": ("rotation", osc(t, -leg_amp, 0)),
            "RightUpLeg": ("rotation", osc(t, -leg_amp, 0, math.pi)),
            "LeftLeg": ("rotation", _keys((0, (knee, 0, 0)), (t[1], (6, 0, 0)),
                                          (t[2], (10, 0, 0)), (t[3], (8, 0, 0)),
                                          (t[4], (knee, 0, 0)))),
            "RightLeg": ("rotation", _keys((0, (10, 0, 0)), (t[1], (8, 0, 0)),
                                           (t[2], (knee, 0, 0)), (t[3], (6, 0, 0)),
                                           (t[4], (10, 0, 0)))),
            "LeftArm": ("rotation", osc(t, arm_amp, 0)),
            "RightArm": ("rotation", osc(t, arm_amp, 0, math.pi)),
            "LeftForeArm": ("rotation", osc(t, 8, 0, math.pi, fore_bend)),
            "RightForeArm": ("rotation", osc(t, 8, 0, 0, fore_bend)),
            "Spine2": ("rotation", [(tt, (lean, 7 * math.sin(2 * math.pi * tt / dur), 0))
                                    for tt in t]),
            "Head": ("rotation", osc(t, -5, 1)),
            "Hips": ("translation", _keys((0, (0.02, 0, 0)), (t[1], (0, -bob, 0)),
                                          (t[2], (-0.02, 0, 0)), (t[3], (0, -bob, 0)),
                                          (t[4], (0.02, 0, 0)))),
        }
    anim(m, "walk", gait(1.0, 30, 42, 22, -14, 4, 0.028))
    if npc:
        # interact: acena / faz reverência (loop)
        anim(m, "interact", {
            "RightArm": ("rotation", _keys((0, (0, 0, 0)), (0.3, (-95, 0, -18)),
                                           (0.7, (-95, 0, -18)), (1.0, (-40, 0, 0)),
                                           (1.4, (0, 0, 0)))),
            "RightForeArm": ("rotation", _keys((0, (0, 0, 0)), (0.3, (-15, 0, -28)),
                                               (0.5, (-15, 0, 22)), (0.7, (-15, 0, -28)),
                                               (1.0, (0, 0, 0)), (1.4, (0, 0, 0)))),
            "Spine2": ("rotation", _keys((0, (0, 0, 0)), (0.35, (16, 0, 0)),
                                         (0.8, (16, 0, 0)), (1.4, (0, 0, 0)))),
            "Head": ("rotation", _keys((0, (0, 0, 0)), (0.35, (12, 0, 0)),
                                       (0.8, (12, 0, 0)), (1.4, (0, 0, 0)))),
        })
        return
    anim(m, "run", gait(0.62, 50, 78, 40, -68, 15, 0.045))
    # attack: golpe descendente com o braço da arma
    anim(m, "attack", {
        "RightArm": ("rotation", _keys((0, (0, 0, 0)), (0.18, (-152, 0, -14)),
                                       (0.36, (-42, 0, 12)), (0.52, (-64, 0, 4)),
                                       (0.78, (0, 0, 0)))),
        "RightForeArm": ("rotation", _keys((0, (0, 0, 0)), (0.18, (-38, 0, 0)),
                                           (0.36, (-4, 0, 0)), (0.78, (0, 0, 0)))),
        "LeftArm": ("rotation", _keys((0, (0, 0, 0)), (0.18, (26, 0, 16)),
                                      (0.36, (-30, 0, -6)), (0.78, (0, 0, 0)))),
        "Spine2": ("rotation", _keys((0, (0, 0, 0)), (0.18, (-7, -20, 0)),
                                     (0.36, (15, 24, 0)), (0.78, (0, 0, 0)))),
        "LeftUpLeg": ("rotation", _keys((0, (0, 0, 0)), (0.36, (-20, 0, 0)),
                                        (0.78, (0, 0, 0)))),
        "RightUpLeg": ("rotation", _keys((0, (0, 0, 0)), (0.36, (14, 0, 0)),
                                         (0.78, (0, 0, 0)))),
        "Hips": ("translation", _keys((0, (0, 0, 0)), (0.18, (0, 0.02, 0)),
                                      (0.36, (0, -0.05, 0.04)), (0.78, (0, 0, 0)))),
    })
    # skill: ergue os dois braços canalizando
    anim(m, "skill", {
        "RightArm": ("rotation", _keys((0, (0, 0, 0)), (0.35, (-168, 0, -22)),
                                       (0.75, (-172, 0, -26)), (1.15, (0, 0, 0)))),
        "LeftArm": ("rotation", _keys((0, (0, 0, 0)), (0.35, (-168, 0, 22)),
                                      (0.75, (-172, 0, 26)), (1.15, (0, 0, 0)))),
        "Spine2": ("rotation", _keys((0, (0, 0, 0)), (0.35, (-10, 0, 0)),
                                     (0.75, (-12, 0, 0)), (1.15, (0, 0, 0)))),
        "Head": ("rotation", _keys((0, (0, 0, 0)), (0.35, (-16, 0, 0)),
                                   (0.75, (-18, 0, 0)), (1.15, (0, 0, 0)))),
        "Hips": ("translation", _keys((0, (0, 0, 0)), (0.2, (0, -0.07, 0)),
                                      (0.5, (0, 0.05, 0)), (0.8, (0, 0.05, 0)),
                                      (1.15, (0, 0, 0)))),
        "LeftUpLeg": ("rotation", _keys((0, (0, 0, 0)), (0.2, (-16, 0, 6)),
                                        (0.5, (-6, 0, 8)), (1.15, (0, 0, 0)))),
        "RightUpLeg": ("rotation", _keys((0, (0, 0, 0)), (0.2, (-16, 0, -6)),
                                         (0.5, (-6, 0, -8)), (1.15, (0, 0, 0)))),
    })
    # defend: escudo/guarda erguida, agachado (loop com retorno)
    pose = {"LeftArm": (-38, 0, -6), "LeftForeArm": (-92, 0, 0),
            "RightArm": (18, 0, -10), "Spine2": (13, -10, 0),
            "Head": (9, 0, 0), "LeftUpLeg": (-24, 0, 4),
            "RightUpLeg": (12, 0, -4), "LeftLeg": (30, 0, 0),
            "RightLeg": (18, 0, 0)}
    chans = {n: ("rotation", _keys((0, (0, 0, 0)), (0.28, p),
                                   (0.72, p), (1.0, (0, 0, 0))))
             for n, p in pose.items()}
    chans["Hips"] = ("translation", _keys((0, (0, 0, 0)), (0.28, (0, -0.08, -0.02)),
                                          (0.72, (0, -0.08, -0.02)), (1.0, (0, 0, 0))))
    anim(m, "defend", chans)
    # hit: recuo
    anim(m, "hit", {
        "Spine2": ("rotation", _keys((0, (0, 0, 0)), (0.13, (-17, 8, 0)),
                                     (0.32, (-6, 0, 0)), (0.55, (0, 0, 0)))),
        "Head": ("rotation", _keys((0, (0, 0, 0)), (0.13, (-22, 0, 0)),
                                   (0.55, (0, 0, 0)))),
        "LeftArm": ("rotation", _keys((0, (0, 0, 0)), (0.13, (24, 0, 34)),
                                      (0.55, (0, 0, 0)))),
        "RightArm": ("rotation", _keys((0, (0, 0, 0)), (0.13, (24, 0, -34)),
                                       (0.55, (0, 0, 0)))),
        "Hips": ("translation", _keys((0, (0, 0, 0)), (0.13, (0, -0.03, -0.05)),
                                      (0.55, (0, 0, 0)))),
    })
    # victory: arma erguida + saltos (loop)
    anim(m, "victory", {
        "RightArm": ("rotation", _keys((0, (-148, 0, -10)), (0.3, (-176, 0, -14)),
                                       (0.6, (-148, 0, -10)), (0.9, (-176, 0, -14)),
                                       (1.2, (-148, 0, -10)))),
        "LeftArm": ("rotation", _keys((0, (-30, 0, 38)), (0.3, (-52, 0, 48)),
                                      (0.6, (-30, 0, 38)), (0.9, (-52, 0, 48)),
                                      (1.2, (-30, 0, 38)))),
        "Head": ("rotation", _keys((0, (-12, 0, 0)), (0.6, (-16, 0, 0)),
                                   (1.2, (-12, 0, 0)))),
        "Hips": ("translation", _keys((0, (0, 0, 0)), (0.3, (0, 0.075, 0)),
                                      (0.6, (0, 0, 0)), (0.9, (0, 0.075, 0)),
                                      (1.2, (0, 0, 0)))),
        "LeftLeg": ("rotation", _keys((0, (14, 0, 0)), (0.3, (30, 0, 0)),
                                      (0.6, (14, 0, 0)), (0.9, (30, 0, 0)),
                                      (1.2, (14, 0, 0)))),
        "RightLeg": ("rotation", _keys((0, (14, 0, 0)), (0.3, (30, 0, 0)),
                                       (0.6, (14, 0, 0)), (0.9, (30, 0, 0)),
                                       (1.2, (14, 0, 0)))),
    })
    # death: cai para trás e fica (sem loop)
    anim(m, "death", {
        "Root": ("rotation", _keys((0, (0, 0, 0)), (0.45, (-16, 0, 0)),
                                   (0.85, (-84, 0, 0)), (1.05, (-88, 0, 0)),
                                   (1.3, (-88, 0, 0)))),
        "LeftArm": ("rotation", _keys((0, (0, 0, 0)), (0.85, (10, 0, 42)),
                                      (1.3, (10, 0, 42)))),
        "RightArm": ("rotation", _keys((0, (0, 0, 0)), (0.85, (10, 0, -42)),
                                       (1.3, (10, 0, -42)))),
        "Head": ("rotation", _keys((0, (0, 0, 0)), (0.85, (14, 0, 0)),
                                   (1.3, (14, 0, 0)))),
        "LeftLeg": ("rotation", _keys((0, (0, 0, 0)), (0.85, (12, 0, 0)),
                                      (1.3, (12, 0, 0)))),
        "RightUpLeg": ("rotation", _keys((0, (0, 0, 0)), (0.85, (-8, 0, -6)),
                                         (1.3, (-8, 0, -6)))),
    })


# --------------------------------------------------------------------------
# Armas e props (geometria presa aos sockets)
# --------------------------------------------------------------------------

def _extra_mats(m):
    m.mat("wood", "#7A4E28", tex="wood")
    m.mat("gold", "#8A6420", tex="metal")
    m.mat("parchment", "#E3C98F", tex="parchment")
    m.mat("bone", "#E8DFC8", tex="bone")


def add_sword(m, sock, blade_h=0.85, blade_w=0.046, rune=True):
    _extra_mats(m)
    sock.add("dark", xf(cyl(0.021, 0.021, 0.17, seg=8), t=(0, -0.085, 0)))
    sock.add("gold", xf(sphere(0.032, 14, 10), t=(0, -0.11, 0)))
    sock.add("gold", xf(box(0.26, 0.035, 0.06), t=(0, 0.095, 0)))
    sock.add("emissive", xf(sphere(0.020, 14, 10), t=(0, 0.095, 0.035)))
    sock.add("metal", xf(blade(blade_w, 0.013, blade_h), t=(0, 0.115, 0)))
    if rune:  # canal luminoso central + fio emissivo (referência do Kael)
        sock.add("emissive", xf(box(0.016, blade_h * 0.80, 0.032),
                                t=(0, 0.115 + blade_h * 0.44, 0)))
        for sd in (1, -1):
            sock.add("emissive", xf(box(0.006, blade_h * 0.72, 0.014),
                                    t=(sd * blade_w * 0.62,
                                       0.115 + blade_h * 0.42, 0)))


def add_dagger(m, sock):
    _extra_mats(m)
    sock.add("dark", xf(cyl(0.018, 0.018, 0.12, seg=8), t=(0, -0.06, 0)))
    sock.add("accent", xf(box(0.11, 0.025, 0.04), t=(0, 0.065, 0)))
    sock.add("metal", xf(blade(0.030, 0.010, 0.34), t=(0, 0.08, 0)))


def add_staff(m, sock, orb_r=0.085, top=0.82):
    _extra_mats(m)
    sock.add("wood", xf(cyl(0.020, 0.026, top + 0.78, seg=8),
                        t=(0, -0.78, 0)))
    for a in range(3):
        ang = math.radians(a * 120)
        sock.add("gold", xf(cone(0.020, 0.20, seg=8),
                            t=(0.055 * math.sin(ang), top - 0.06,
                               0.055 * math.cos(ang)),
                            rot=(18 * math.cos(ang), 0, -18 * math.sin(ang))))
    sock.add("emissive", xf(sphere(orb_r, 14, 10), t=(0, top + 0.10, 0)))
    ring = [(0.125 * math.sin(2 * math.pi * i / 14),
             top + 0.10 + 0.125 * math.cos(2 * math.pi * i / 14), 0)
            for i in range(15)]
    sock.add("gold", tube(ring, [0.011] * 15, seg=8, cap_ends=False))


def add_bow(m, sock):
    _extra_mats(m)
    pts, radii = [], []
    for i in range(13):
        t = -1 + 2 * i / 12
        pts.append((0, 0.92 * t, 0.24 * (1 - t * t) - 0.24))
        radii.append(0.017 + 0.014 * (1 - abs(t)))
    sock.add("wood", tube(pts, radii, seg=8))
    sock.add("emissive", tube([(0, -0.92, -0.24), (0, 0.92, -0.24)],
                            [0.0035, 0.0035], seg=8))  # corda
    sock.add("dark", xf(cyl(0.024, 0.024, 0.14, seg=8), t=(0, -0.07, 0)))
    for s in (1, -1):  # pontas reforçadas
        sock.add("emissive", xf(sphere(0.026, 14, 10), t=(0, s * 0.92, -0.24)))


def add_shield(m, sock, w=0.48, h=0.64, round_=False):
    _extra_mats(m)
    if round_:
        sock.add("primary", xf(cyl(w / 2, w / 2, 0.045, seg=8),
                               t=(0, 0, -0.02), rot=(90, 0, 0)))
        sock.add("accent", xf(cyl(w / 2 + 0.012, w / 2 + 0.012, 0.02, seg=8,
                                  cap_top=False, cap_bottom=False),
                              t=(0, 0, -0.005), rot=(90, 0, 0)))
    else:
        sock.add("primary", xf(tbox(w * 0.28, 0.05, w, 0.065, h),
                               t=(0, -h / 2, 0)))
        sock.add("secondary", xf(tbox(w * 0.20, 0.02, w * 0.82, 0.02, h * 0.86),
                                 t=(0, -h * 0.43, 0.038)))
    sock.add("metal", xf(sphere(0.075, 14, 10), t=(0, 0.02, 0.045),
                         scale=(1, 1, 0.55)))
    sock.add("emissive", xf(box(0.05, h * 0.55, 0.02), t=(0, 0, 0.055)))
    sock.add("emissive", xf(box(w * 0.55, 0.05, 0.02), t=(0, h * 0.14, 0.055)))


def add_circlet(m, helm, r=0.132):
    _extra_mats(m)
    pts = [(r * math.sin(2 * math.pi * i / 16), 0.085,
            r * math.cos(2 * math.pi * i / 16)) for i in range(17)]
    helm.add("gold", tube(pts, [0.008] * 17, seg=8, cap_ends=False))
    helm.add("emissive", xf(sphere(0.020, 14, 10), t=(0, 0.085, r)))


# --------------------------------------------------------------------------
# Heróis
# --------------------------------------------------------------------------

def hero_kael():
    m = build_humanoid(
        "kael",
        dict(skin="#D9A67C", primary="#33333D", secondary="#452028",
             accent="#8F1D22", dark="#101013", metal="#3A3A42",
             emissive="#FF2A1E", iris="#7A1610", glow_eyes=True),
        bulk=1.02, cape="#17171C", hair="#17120E", skirt=True,
        pauldrons=1.18, emblem=True)
    add_sword(m, m.find("weapon_r"), blade_h=1.02, blade_w=0.052)
    head = m.find("Head")  # máscara escura cobrindo nariz/boca/queixo
    head.add("primary", xf(ellipsoid(0.098, 0.095, 0.092),
                           t=(0, 0.055, 0.040)))
    head.add("primary", xf(ellipsoid(0.075, 0.060, 0.065),
                           t=(0, 0.005, 0.055)))
    head.add("primary", xf(ellipsoid(0.030, 0.045, 0.030),
                           t=(0, 0.105, 0.095)))  # ponte sobre o nariz
    head.add("primary", xf(box(0.150, 0.045, 0.050), t=(0, 0.095, 0.085),
                           rot=(8, 0, 0)))  # faixa superior da máscara
    head.add("emissive", xf(box(0.008, 0.085, 0.010), t=(0, 0.050, 0.130)))
    for sd in (1, -1):
        head.add("emissive", xf(box(0.045, 0.007, 0.010),
                                t=(sd * 0.045, 0.075, 0.112),
                                rot=(0, sd * 18, sd * 24)))
        head.add("dark", xf(box(0.030, 0.006, 0.008),
                            t=(sd * 0.028, 0.018, 0.118),
                            rot=(0, sd * 10, 0)))  # respiros da máscara
    spine2 = m.find("Spine2")  # linhas de energia vermelha no peitoral
    for sd in (1, -1):
        spine2.add("emissive", tube(
            [(sd * 0.02, 0.27, 0.135), (sd * 0.11, 0.17, 0.145),
             (sd * 0.07, 0.02, 0.125)], [0.006, 0.007, 0.005], seg=8))
        fore = m.find("LeftForeArm" if sd > 0 else "RightForeArm")
        fore.add("emissive", xf(box(0.010, 0.13, 0.010),
                                t=(sd * 0.045, -0.16, 0.035)))
    return m


def hero_lunara():
    # Referência do usuário: elfa de cabelo roxo, armadura escura com
    # roxo luminoso, gema no peito, capa roxa, orelhas élficas.
    m = build_humanoid(
        "lunara",
        dict(skin="#EBC39E", primary="#3A2A52", secondary="#4A2F6B",
             accent="#9B5BD6", dark="#241838", metal="#9A86BC",
             emissive="#C05CFF", iris="#7A3FD1"),
        bulk=0.95, cape="#3D1E5E", hair="#6D28B8",
        pauldrons=1.0, emblem=True)  # emblem = gema luminosa no peito
    _extra_mats(m)
    bow_sock = m.find("weapon_l"); bow_sock.rot = (0, 78, 0)
    add_bow(m, bow_sock)
    head = m.find("Head")  # cabelo longo roxo + orelhas élficas pontudas
    head.add("hair", xf(ellipsoid(0.115, 0.38, 0.055), t=(0, -0.16, -0.150),
                        rot=(5, 0, 0)))
    for sd in (1, -1):
        head.add("skin", xf(cone(0.026, 0.14, seg=8),
                            t=(sd * 0.135, 0.150, -0.01),
                            rot=(0, 0, -sd * 68)))
    spine2 = m.find("Spine2")  # aljava com flechas
    spine2.add("dark", xf(cyl(0.055, 0.065, 0.42, seg=8, cap_top=False),
                          t=(0.13, -0.05, -0.21), rot=(14, 0, -10)))
    for dx in (-0.03, 0.0, 0.03):
        spine2.add("wood", xf(cyl(0.006, 0.006, 0.30, seg=8),
                              t=(0.13 + dx, 0.28, -0.26), rot=(14, 0, -10)))
        spine2.add("emissive", xf(cone(0.022, 0.07, seg=8),
                                  t=(0.13 + dx, 0.42, -0.285),
                                  rot=(14, 0, -10)))
    hips = m.find("Hips")  # tabardo frontal roxo com runas (referência)
    hips.add("secondary", xf(tbox(0.055, 0.016, 0.085, 0.016, 0.44),
                             t=(0, -0.44, 0.140), rot=(4, 0, 0)))
    for i in range(3):
        hips.add("emissive", xf(ellipsoid(0.016, 0.026, 0.008),
                                t=(0, -0.16 - 0.15 * i, 0.150)))
    add_circlet(m, m.find("helm"), r=0.145)
    return m


def hero_morvan():
    m = build_humanoid(
        "morvan",
        dict(skin="#CFA87F", primary="#3A2854", secondary="#4A2F6B",
             accent="#6D3FA8", dark="#160D24", metal="#7E6AA8",
             emissive="#B46CFF", glow_eyes=True, iris="#7A3FD1"),
        bulk=0.95, hood="#241538", robe="#2E1B45", pauldrons=0.9,
        emblem=True)
    _extra_mats(m)
    add_staff(m, m.find("weapon_r"))
    hips = m.find("Hips")  # grimório no cinto
    hips.add("dark", xf(box(0.16, 0.22, 0.055), t=(-0.24, -0.10, 0.06),
                        rot=(0, 18, 6)))
    hips.add("parchment", xf(box(0.135, 0.195, 0.058), t=(-0.24, -0.10, 0.062),
                             rot=(0, 18, 6)))
    hips.add("emissive", xf(sphere(0.028, 14, 10), t=(-0.255, -0.10, 0.10)))
    for s in (1, -1):  # cristais nos ombros
        arm = m.find("LeftArm" if s > 0 else "RightArm")
        arm.add("emissive", xf(cone(0.035, 0.17, seg=8),
                               t=(s * 0.05, 0.06, 0), rot=(0, 0, -s * 24)))
    return m


def hero_ryker():
    # Referência: assassino de preto e carmesim, adagas com brilho vermelho.
    m = build_humanoid(
        "ryker",
        dict(skin="#BE8459", primary="#322A30", secondary="#5A1E30",
             accent="#8F1D2E", dark="#0F0C0E", metal="#5E565E",
             emissive="#FF2A3C", glow_eyes=True, iris="#8C2A14"),
        bulk=0.86, hood="#1E1A18", pauldrons=0.75)
    head = m.find("Head")  # máscara
    head.add("dark", xf(box(0.165, 0.105, 0.11), t=(0, 0.065, 0.055)))
    head.add("primary", xf(box(0.17, 0.03, 0.115), t=(0, 0.115, 0.055)))
    spine2 = m.find("Spine2")  # cachecol
    pts = [(0.135 * math.sin(2 * math.pi * i / 14), 0.30,
            0.135 * math.cos(2 * math.pi * i / 14)) for i in range(15)]
    spine2.add("primary", tube(pts, [0.042] * 15, seg=8, cap_ends=False))
    spine2.add("primary", xf(box(0.09, 0.34, 0.03), t=(-0.10, 0.10, -0.16),
                             rot=(10, 0, 8)))  # ponta do cachecol
    for sock_name in ("weapon_r", "weapon_l"):  # adagas invertidas
        sock = m.find(sock_name)
        sock.rot = (180, 0, 0)
        add_dagger(m, sock)
    return m


def hero_theron():
    # Referência: paladino de armadura preta e dourada, capa vinho, escudo dourado.
    m = build_humanoid(
        "theron",
        dict(skin="#A9744A", primary="#38323F", secondary="#66202F",
             accent="#A87F2F", dark="#141218", metal="#B08A3E",
             emissive="#FFD97A", iris="#5A3A14"),
        bulk=1.28, cape="#5A1622", skirt=True, pauldrons=1.28, emblem=True)
    _extra_mats(m)
    add_sword(m, m.find("weapon_r"), blade_h=1.05, blade_w=0.068)
    add_shield(m, m.find("shield_l"), w=0.54, h=0.72)
    helm = m.find("helm")  # elmo dourado com chifres e crista vinho
    helm.add("metal", xf(sphere(0.148, 14, 10), t=(0, 0.035, -0.01),
                         scale=(0.98, 0.92, 1.02)))
    helm.add("metal", xf(box(0.045, 0.13, 0.03), t=(0, -0.045, 0.125)))
    helm.add("secondary", xf(box(0.035, 0.13, 0.30), t=(0, 0.155, -0.01)))
    for s in (1, -1):
        pts = [(s * 0.13, 0.05, 0), (s * 0.24, 0.10, -0.02),
               (s * 0.30, 0.22, -0.03)]
        helm.add("gold", tube(pts, [0.032, 0.024, 0.006], seg=8))
    return m


# --------------------------------------------------------------------------
# NPCs
# --------------------------------------------------------------------------

def npc_forja():
    m = build_humanoid(
        "forja",
        dict(skin="#C98D64", primary="#78716C", secondary="#44403C",
             accent="#B45309", dark="#292524", metal="#A8A29E",
             emissive="#F97316"),
        bulk=1.18, beard="#57534E", pauldrons=0.9)
    _extra_mats(m)
    spine2 = m.find("Spine2")  # avental de couro
    spine2.add("dark", xf(box(0.40, 0.62, 0.03), t=(0, -0.12, 0.155)))
    sock = m.find("weapon_r")  # martelo
    sock.add("wood", xf(cyl(0.022, 0.026, 0.52, seg=8), t=(0, -0.12, 0)))
    sock.add("metal", xf(box(0.26, 0.115, 0.115), t=(0, 0.43, 0)))
    sock.add("emissive", xf(box(0.265, 0.04, 0.12), t=(0, 0.43, 0)))
    head = m.find("Head")  # faixa na testa
    head.add("primary", xf(cyl(0.132, 0.132, 0.055, seg=8,
                               cap_top=False, cap_bottom=False),
                           t=(0, 0.175, 0.005)))
    return m


def npc_mercador():
    m = build_humanoid(
        "mercador",
        dict(skin="#E8B48C", primary="#0F766E", secondary="#713F12",
             accent="#F59E0B", dark="#292524", metal="#D6D3D1",
             emissive="#FBBF24"),
        bulk=1.08, hair="#292524", pauldrons=0.8)
    _extra_mats(m)
    head = m.find("Head")  # chapéu de aba
    head.add("secondary", xf(cyl(0.21, 0.21, 0.025, seg=8), t=(0, 0.225, 0)))
    head.add("secondary", xf(cyl(0.125, 0.135, 0.14, seg=8), t=(0, 0.225, 0)))
    head.add("gold", xf(cyl(0.138, 0.140, 0.04, seg=8, cap_top=False,
                            cap_bottom=False), t=(0, 0.225, 0)))
    spine2 = m.find("Spine2")  # saco nas costas
    spine2.add("secondary", xf(sphere(0.24, 14, 10), t=(0, 0.02, -0.30),
                               scale=(1.0, 1.15, 0.85)))
    spine2.add("dark", xf(cone(0.09, 0.14, seg=8), t=(0, 0.30, -0.28)))
    hips = m.find("Hips")  # bolsa de moedas
    hips.add("gold", xf(sphere(0.085, 14, 10), t=(0.24, -0.06, 0.10),
                        scale=(1, 1.1, 1)))
    sock = m.find("weapon_l")  # moedas na mão
    for dx, dy in ((-0.03, 0.0), (0.03, 0.01), (0.0, 0.035)):
        sock.add("gold", xf(cyl(0.032, 0.032, 0.010, seg=8),
                            t=(dx, dy, 0.01), rot=(70, 0, 0)))
    return m


def npc_missoes():
    m = build_humanoid(
        "missoes",
        dict(skin="#F2C9A4", primary="#92400E", secondary="#57534E",
             accent="#FDE68A", dark="#292524", metal="#D6D3D1",
             emissive="#FBBF24"),
        bulk=0.94, hair="#78350F", pauldrons=0.8)
    _extra_mats(m)
    sock = m.find("weapon_r")  # pergaminho
    sock.add("parchment", xf(cyl(0.038, 0.038, 0.36, seg=8),
                             t=(0, 0.02, 0), rot=(0, 0, 78)))
    sock.add("primary", xf(cyl(0.042, 0.042, 0.05, seg=8),
                           t=(0, 0.02, 0), rot=(0, 0, 78)))
    hips = m.find("Hips")  # bolsa lateral com pergaminhos
    hips.add("dark", xf(box(0.20, 0.24, 0.09), t=(-0.27, -0.12, 0.02),
                        rot=(0, 12, 0)))
    hips.add("parchment", xf(cyl(0.030, 0.030, 0.26, seg=8),
                             t=(-0.29, 0.06, 0.02), rot=(8, 0, 10)))
    head = m.find("Head")  # pena no chapéu simples
    head.add("primary", xf(cyl(0.145, 0.155, 0.07, seg=8), t=(0, 0.21, 0)))
    head.add("emissive", xf(cone(0.025, 0.20, seg=8), t=(0.13, 0.24, 0),
                            rot=(0, 0, -32)))
    return m


def npc_zaap():
    m = build_humanoid(
        "zaap",
        dict(skin="#E8B48C", primary="#7C3AED", secondary="#4C1D95",
             accent="#FDE68A", dark="#2E1065", metal="#C4B5FD",
             emissive="#FDE68A", glow_eyes=True),
        bulk=0.92, robe="#5B21B6", beard="#E7E5E4", pauldrons=0.8)
    _extra_mats(m)
    head = m.find("Head")  # chapéu pontudo torto com estrelas
    head.add("primary", xf(cyl(0.23, 0.23, 0.025, seg=8), t=(0, 0.215, 0)))
    head.add("primary", xf(cone(0.155, 0.34, seg=8), t=(0, 0.22, 0),
                           rot=(0, 0, 7)))
    head.add("primary", xf(cone(0.075, 0.26, seg=8), t=(0.07, 0.48, 0),
                           rot=(0, 0, 48)))
    for dx, dy, dz in ((0.10, 0.32, 0.10), (-0.09, 0.40, 0.07),
                       (0.02, 0.46, -0.08)):
        head.add("emissive", xf(sphere(0.022, 14, 10), t=(dx, dy, dz)))
    add_staff(m, m.find("weapon_r"), orb_r=0.06, top=0.66)
    return m


def npc_guia():
    m = build_humanoid(
        "guia",
        dict(skin="#D9B08C", primary="#15803D", secondary="#713F12",
             accent="#FDE68A", dark="#292524", metal="#A8A29E",
             emissive="#FBBF24"),
        bulk=0.96, hood="#166534", pauldrons=0.8)
    _extra_mats(m)
    sock = m.find("weapon_r")  # lanterna pendurada
    sock.add("dark", tube([(0, 0.02, 0), (0, -0.10, 0.02), (0, -0.16, 0)],
                          [0.008, 0.008, 0.008], seg=8))
    sock.add("metal", xf(box(0.13, 0.03, 0.13), t=(0, -0.175, 0)))
    sock.add("emissive", xf(box(0.095, 0.13, 0.095), t=(0, -0.26, 0)))
    sock.add("metal", xf(box(0.13, 0.03, 0.13), t=(0, -0.345, 0)))
    for dx in (-0.055, 0.055):
        for dz in (-0.055, 0.055):
            sock.add("dark", xf(box(0.016, 0.16, 0.016), t=(dx, -0.26, dz)))
    stick = m.find("weapon_l")  # bastão de caminhada
    stick.add("wood", xf(cyl(0.018, 0.022, 1.45, seg=8), t=(0, -0.85, 0)))
    spine2 = m.find("Spine2")  # mochila
    spine2.add("secondary", xf(box(0.34, 0.44, 0.20), t=(0, 0.02, -0.26)))
    spine2.add("dark", xf(box(0.36, 0.10, 0.22), t=(0, 0.26, -0.26)))
    return m


def npc_aliado():
    m = build_humanoid(
        "aliado",
        dict(skin="#E8B48C", primary="#64748B", secondary="#334155",
             accent="#E2E8F0", dark="#1E293B", metal="#CBD5E1",
             emissive="#93C5FD"),
        bulk=1.05, skirt=True, pauldrons=1.1)
    _extra_mats(m)
    add_sword(m, m.find("weapon_r"), blade_h=0.62, blade_w=0.040, rune=False)
    add_shield(m, m.find("shield_l"), w=0.46, h=0.46, round_=True)
    helm = m.find("helm")  # capacete simples com nasal
    helm.add("metal", xf(sphere(0.145, 14, 10), t=(0, 0.03, -0.01),
                         scale=(0.98, 0.88, 1.02)))
    helm.add("metal", xf(box(0.04, 0.12, 0.025), t=(0, -0.05, 0.125)))
    helm.add("accent", xf(cyl(0.148, 0.150, 0.035, seg=8, cap_top=False,
                              cap_bottom=False), t=(0, -0.01, 0)))
    return m


# --------------------------------------------------------------------------
# Dragões: cabeça para +Z, cauda para -Z, ~1,6 m de altura,
# ~3,4 m de comprimento, ~3,6 m de envergadura (base).
# --------------------------------------------------------------------------

DRAGONS = {
    "ignar": dict(body="#4A1710", belly="#B06A35", membrane="#8A2E14",
                  accent="#FF7A1A", eye="#FFB020", dark="#2B1B14", horn="curved",
                  spike="#F97316", spike_emissive=True, crest="fin",
                  tail_tip="spade"),
    "glacius": dict(body="#3D6478", belly="#DCEEF5", membrane="#A8CFE0",
                    accent="#BFF1FF", eye="#38BDF8", dark="#0E4A66", horn="crystal",
                    spike="#A5F3FC", spike_emissive=True, crest="crystal",
                    tail_tip="crystal"),
    "noxar": dict(body="#2A1B3D", belly="#5E4485", membrane="#452A6E",
                  accent="#C084FC", eye="#D8B4FE", dark="#170B28", horn="long",
                  spike="#1E1033", spike_emissive=False, crest="spikes",
                  tail_tip="spade"),
    "sylvara": dict(body="#24482B", belly="#93A86B", membrane="#35663A",
                    accent="#F9A8D4", eye="#A3E635", dark="#3F2A14", horn="branch",
                    spike="#22C55E", spike_emissive=False, crest="leaves",
                    tail_tip="leaf"),
    "aetherion": dict(body="#9A8B62", belly="#F0E2BC", membrane="#DEC48F",
                      accent="#FFB020", eye="#FFD34D", dark="#6B4A1F", horn="curved",
                      spike="#FBBF24", spike_emissive=True, crest="fin",
                      tail_tip="fin", halo=True),
}

STAGES = {  # multiplicadores de chifres/espinhos/asas + runas emissivas
    "base": dict(horn=1.0, spike=1.0, wing=1.0, runes=0, scale=1.0),
    "adulto": dict(horn=1.32, spike=1.38, wing=1.10, runes=1, scale=1.13),
    "ancestral": dict(horn=1.65, spike=1.75, wing=1.22, runes=2, scale=1.27),
}


def _spike(node, mat, t, h, r, rot=(-16, 0, 0), seg=8):
    node.add(mat, xf(cone(r, h, seg=seg), t=t, rot=rot))


def _wing(m, spine, side, kw):
    """Asa V2: levantada em diedro, braço musculoso, membrana recortada
    em leque com dedos curvos. Wing{side}1 > Wing{side}2."""
    s = 1 if side == "L" else -1
    l1, l2 = 0.98 * kw, 1.18 * kw
    w1 = spine.add_child(Node(f"Wing{side}1", t=(s * 0.24, 0.30, 0.34),
                              rot=(0, s * 6, s * 44)))
    w1.add("body", xf(ellipsoid(0.13, 0.11, 0.14), t=(s * 0.04, 0, 0)))
    w1.add("body", xf(cyl(0.085, 0.048, l1, seg=8), rot=(0, 0, -s * 90)))
    w1.add("body", xf(ellipsoid(0.30 * kw, 0.055, 0.075),
                      t=(s * 0.34 * kw, 0.015, -0.02)))
    # membrana interna em leque (borda de fuga com recortes)
    sh = (0, -0.015, 0.05)
    el = (s * l1, -0.015, 0.0)
    trail = [(s * 0.74 * kw, -0.05, -0.58 * kw),
             (s * 0.52 * kw, -0.07, -0.86 * kw),
             (s * 0.28 * kw, -0.07, -1.02 * kw),
             (s * 0.02, -0.05, -0.78 * kw)]
    pts = [el] + trail
    for i in range(len(pts) - 1):
        a, b, c = sh, pts[i], pts[i + 1]
        w1.add("membrane", tri(a, b, c) if s > 0 else tri(a, c, b))
    for p in trail:  # dedos escuros ate a borda recortada
        w1.add("dark", tube([(s * 0.04, -0.005, 0.03),
                             (p[0] * 0.55, -0.025, p[2] * 0.55), p],
                            [0.024, 0.016, 0.007], seg=8))
    w2 = w1.add_child(Node(f"Wing{side}2", t=(s * l1, 0, 0),
                           rot=(0, s * 14, -s * 16)))
    w2.add("body", xf(ellipsoid(0.075, 0.065, 0.08)))
    w2.add("body", xf(cyl(0.048, 0.016, l2, seg=8), rot=(0, 0, -s * 90)))
    w2.add("dark", xf(cone(0.030, 0.16, seg=8), t=(0, 0.02, 0.04),
                      rot=(62, 0, 0)))  # garra do cotovelo
    tip = (s * l2, -0.01, -0.05 * kw)
    trail2 = [(s * 0.90 * kw, -0.04, -0.46 * kw),
              (s * 0.64 * kw, -0.06, -0.76 * kw),
              (s * 0.36 * kw, -0.06, -0.92 * kw),
              (s * 0.04, -0.05, -0.80 * kw)]
    pts2 = [tip] + trail2
    for i in range(len(pts2) - 1):
        a, b, c = (0, -0.015, 0), pts2[i], pts2[i + 1]
        w2.add("membrane", tri(a, b, c) if s > 0 else tri(a, c, b))
    for p in trail2:  # dedos curvos escuros até a borda
        w2.add("dark", tube([(0, 0.005, 0),
                             (p[0] * 0.55, -0.02, p[2] * 0.5), p],
                            [0.023, 0.015, 0.006], seg=8))
    return w1, w2


def _dragon_leg(spine, name, s, front):
    """Pata V2: coxa musculosa, junta arredondada, pé com dedos e garras."""
    if front:
        leg = spine.add_child(Node(name, t=(s * 0.22, -0.24, 0.56)))
        leg.add("body", xf(ellipsoid(0.088, 0.23, 0.13),
                           t=(s * 0.02, -0.05, 0.01)))
        leg.add("body", limb(0.088, 0.060, 0.34, seg=8))
        shin = leg.add_child(Node(f"FrontShin{'L' if s > 0 else 'R'}",
                                  t=(0, -0.34, 0)))
        shin.add("body", xf(sphere(0.052, 14, 10)))
        shin.add("body", limb(0.058, 0.042, 0.20, seg=8))
        foot_y = -0.17
    else:
        leg = spine.add_child(Node(name, t=(s * 0.24, -0.18, -0.56),
                                   rot=(-14, 0, 0)))
        leg.add("body", xf(ellipsoid(0.11, 0.29, 0.19),
                           t=(s * 0.04, -0.10, -0.02)))
        leg.add("body", limb(0.105, 0.068, 0.36, seg=8))
        shin = leg.add_child(Node(f"HindShin{'L' if s > 0 else 'R'}",
                                  t=(0, -0.36, 0), rot=(22, 0, 0)))
        shin.add("body", xf(sphere(0.056, 14, 10)))
        shin.add("body", limb(0.062, 0.044, 0.24, seg=8))
        foot_y = -0.20
    tilt = 0 if front else -8
    shin.add("body", xf(ellipsoid(0.075, 0.042, 0.13),
                        t=(0, foot_y, 0.045), rot=(tilt, 0, 0)))
    for dx in (-0.052, 0.0, 0.052):  # dedos + garras
        shin.add("body", xf(ellipsoid(0.028, 0.026, 0.055),
                            t=(dx, foot_y - 0.012, 0.155), rot=(tilt, 0, 0)))
        shin.add("dark", tube(
            [(dx, foot_y - 0.005, 0.185), (dx, foot_y - 0.025, 0.28),
             (dx, foot_y - 0.07, 0.33)], [0.022, 0.015, 0.003], seg=8))
    shin.add("dark", xf(cone(0.016, 0.08, seg=8),
                        t=(0, foot_y - 0.01, -0.075), rot=(-96 + tilt, 0, 0)))
    return leg


def build_dragon(species, stage):
    cfg = DRAGONS[species]
    st = STAGES[stage]
    name = species if stage == "base" else f"{species}_{stage}"
    m = Model(name)
    m.root.scale = st["scale"]  # adulto/ancestral maiores de verdade
    m.mat("body", cfg["body"], tex="scales")
    m.mat("belly", cfg["belly"], tex="belly")
    m.mat("membrane", cfg["membrane"], tex="membrane", double=True,
          alpha=0.92)
    m.mat("accent", cfg["accent"], tex="crystal", emissive=cfg["accent"])
    m.mat("dark", cfg["dark"], tex="bone")
    m.mat("spike", cfg["spike"], tex="crystal",
          emissive=cfg["spike"] if cfg["spike_emissive"] else None)
    m.mat("eye", cfg.get("eye", cfg["accent"]), rough=0.12,
          emissive=cfg.get("eye", cfg["accent"]))
    m.mat("bone", "#E8DFC8", tex="bone")
    m.mat("tongue", "#8E2F3C", tex="skin")
    m.mat("saddle", "#2E2018", tex="leather")
    kh, ks, kw = st["horn"], st["spike"], st["wing"]

    spine = m.root.add_child(Node("Spine", t=(0, 0.88, 0.05)))
    spine.add("body", xf(ellipsoid(0.295, 0.30, 0.88), t=(0, 0.03, -0.04)))
    spine.add("body", xf(ellipsoid(0.30, 0.325, 0.42), t=(0, 0.05, 0.52)))
    spine.add("body", xf(ellipsoid(0.285, 0.295, 0.42), t=(0, 0.06, -0.54)))
    spine.add("belly", xf(ellipsoid(0.225, 0.235, 0.72), t=(0, -0.12, 0.02)))
    # nucleo elemental luminoso no peito + rachaduras de energia
    spine.add("accent", xf(ellipsoid(0.055, 0.09, 0.035), t=(0, -0.04, 0.88)))
    for s_ in (1, -1):
        spine.add("accent", tube(
            [(s_ * 0.05, -0.02, 0.84), (s_ * 0.20, 0.06, 0.55),
             (s_ * 0.27, 0.02, 0.18), (s_ * 0.25, -0.04, -0.25)],
            [0.016, 0.013, 0.010, 0.006], seg=8))
        spine.add("accent", tube(
            [(s_ * 0.04, -0.20, 0.80), (s_ * 0.17, -0.16, 0.45),
             (s_ * 0.22, -0.18, 0.05)],
            [0.012, 0.009, 0.005], seg=8))
    for i in range(7):  # placas do ventre segmentadas
        z = 0.52 - 0.17 * i
        spine.add("belly", xf(ellipsoid(0.19 - 0.010 * abs(i - 3), 0.09, 0.085),
                              t=(0, -0.28 + 0.012 * abs(i - 3), z)))
    for s_ in (1, -1):  # escamas dos flancos
        for i in range(5):
            spine.add("body", xf(ellipsoid(0.028, 0.075, 0.11),
                                 t=(s_ * 0.285, 0.08, 0.46 - 0.23 * i)))
    for i in range(9):  # escamas dorsais sobrepostas (relevo real)
        z = 0.62 - 0.155 * i
        if abs(z - 0.02) < 0.22:
            continue  # vão da sela
        for sd in (1, -1):
            spine.add("body", xf(ellipsoid(0.075, 0.026, 0.08),
                                 t=(sd * 0.11, 0.30 - 0.03 * abs(z), z),
                                 rot=(-14, sd * 18, sd * 22)))
    # manta da sela arredondada sob o socket
    spine.add("saddle", xf(ellipsoid(0.18, 0.035, 0.26), t=(0, 0.315, 0.02)))
    spine.add("saddle", xf(ellipsoid(0.125, 0.045, 0.18), t=(0, 0.345, 0.02)))
    spine.add("accent", xf(ellipsoid(0.028, 0.018, 0.028), t=(0, 0.38, 0.16)))
    spine.add_child(Node("dragonSaddleAnchor", t=(0, 0.40, 0.02)))
    # espinhos dorsais (vão livre onde fica a sela)
    for i, z in enumerate((0.68, 0.50, -0.42, -0.60, -0.76)):
        h = (0.22 - 0.014 * i) * ks
        if cfg["crest"] == "crystal":
            h *= 1.35 if i % 2 == 0 else 0.8
        _spike(spine, "spike", (0, 0.30 - 0.02 * abs(z), z), h, 0.052 * ks)
    if st["runes"]:
        for s in (1, -1):
            for i, z in enumerate((0.42, 0.12, -0.18, -0.48)):
                if st["runes"] == 1 and i % 2:
                    continue
                spine.add("accent", xf(box(0.02, 0.09, 0.05),
                                       t=(s * 0.30, 0.10, z),
                                       rot=(0, 0, s * 18)))

    # pescoço e cabeça
    neck1 = spine.add_child(Node("Neck1", t=(0, 0.14, 0.72), rot=(42, 0, 0)))
    neck1.add("body", cyl(0.19, 0.14, 0.56, seg=10))
    neck1.add("belly", xf(box(0.13, 0.42, 0.055), t=(0, 0.23, 0.125)))
    for i in range(4):  # placas da garganta
        neck1.add("belly", xf(ellipsoid(0.095 - 0.010 * i, 0.035, 0.05),
                              t=(0, 0.06 + 0.13 * i, 0.145 - 0.012 * i)))
    neck2 = neck1.add_child(Node("Neck2", t=(0, 0.56, 0), rot=(-26, 0, 0)))
    neck2.add("body", cyl(0.14, 0.108, 0.45, seg=10))
    neck2.add("belly", xf(box(0.10, 0.34, 0.05), t=(0, 0.18, 0.10)))
    for neck, ys, r in ((neck1, (0.10, 0.26, 0.42), 0.17),
                        (neck2, (0.10, 0.24, 0.38), 0.13)):
        for y in ys:
            _spike(neck, "spike", (0, y, -r + 0.03), 0.19 * ks, 0.040 * ks,
                   rot=(-72, 0, 0))
    head = neck2.add_child(Node("Head", t=(0, 0.45, 0), rot=(-18, 0, 0)))
    head.add("body", xf(ellipsoid(0.15, 0.165, 0.26), t=(0, 0.05, 0.0)))
    head.add("body", xf(ecyl(0.105, 0.095, 0.062, 0.058, 0.48, seg=10),
                        t=(0, -0.02, 0.12), rot=(90, 0, 0)))  # focinho longo
    head.add("body", xf(ellipsoid(0.075, 0.05, 0.20),
                        t=(0, 0.07, 0.36)))  # ponte do nariz
    _spike(head, "spike", (0, 0.10, 0.42), 0.13 * ks, 0.030 * ks,
           rot=(-38, 0, 0))  # chifre nasal
    head.add("belly", xf(box(0.12, 0.05, 0.38), t=(0, -0.115, 0.32)))
    for s in (1, -1):
        head.add("body", xf(box(0.09, 0.045, 0.16), t=(s * 0.095, 0.145, 0.10),
                            rot=(-8, s * 14, s * 18)))  # sobrancelha
        head.add("eye", xf(ellipsoid(0.036, 0.040, 0.036),
                           t=(s * 0.102, 0.085, 0.145)))
        head.add("dark", xf(ellipsoid(0.006, 0.020, 0.010),
                            t=(s * 0.128, 0.085, 0.160)))  # pupila vertical
        head.add("dark", xf(sphere(0.018, 14, 10), t=(s * 0.040, 0.03, 0.53)))
        head.add("bone", xf(cone(0.020, 0.13, seg=8),
                            t=(s * 0.056, -0.115, 0.50), rot=(178, 0, 0)))
        for tz in (0.43, 0.35, 0.27, 0.20):
            head.add("bone", xf(cone(0.013, 0.055, seg=8),
                                t=(s * 0.068, -0.115, tz), rot=(178, 0, 0)))
        # membrana da bochecha
        a, b, c = ((s * 0.14, 0.10, -0.05), (s * 0.30, 0.02, -0.24),
                   (s * 0.15, -0.08, -0.16))
        head.add("membrane", tri(a, b, c) if s > 0 else tri(a, c, b))
        # chifres por espécie
        base = (s * 0.085, 0.17, -0.07)
        if cfg["horn"] == "curved":
            pts = [base,
                   (s * (0.085 + 0.07 * kh), 0.17 + 0.10 * kh, -0.07 - 0.16 * kh),
                   (s * (0.085 + 0.09 * kh), 0.17 + 0.13 * kh, -0.07 - 0.34 * kh)]
            head.add("dark", tube(pts, [0.040 * kh, 0.028 * kh, 0.006], seg=8))
        elif cfg["horn"] == "long":
            pts = [base,
                   (s * (0.085 + 0.05 * kh), 0.17 + 0.16 * kh, -0.07 - 0.22 * kh),
                   (s * (0.085 + 0.06 * kh), 0.17 + 0.24 * kh, -0.07 - 0.46 * kh)]
            head.add("dark", tube(pts, [0.036 * kh, 0.024 * kh, 0.004], seg=8))
        elif cfg["horn"] == "crystal":
            head.add("spike", xf(cone(0.055 * kh, 0.42 * kh, seg=8),
                                 t=base, rot=(-52, 0, -s * 14)))
            head.add("spike", xf(cone(0.038 * kh, 0.28 * kh, seg=8),
                                 t=(s * 0.13, 0.13, -0.03),
                                 rot=(-38, 0, -s * 30)))
        elif cfg["horn"] == "branch":
            pts = [base,
                   (s * (0.085 + 0.10 * kh), 0.17 + 0.16 * kh, -0.07 - 0.10 * kh),
                   (s * (0.085 + 0.16 * kh), 0.17 + 0.24 * kh, -0.07 - 0.16 * kh)]
            head.add("dark", tube(pts, [0.034 * kh, 0.024 * kh, 0.010], seg=8))
            for fy, fz, tilt in ((0.30, -0.12, -30), (0.40, -0.15, -52)):
                head.add("dark", xf(cone(0.016, 0.17 * kh, seg=8),
                                    t=(s * (0.085 + 0.13 * kh),
                                       0.17 + fy * kh - 0.13, fz),
                                    rot=(tilt, 0, -s * 36)))
            head.add("spike", xf(sphere(0.045, 14, 10),
                                 t=(s * (0.085 + 0.16 * kh), 0.17 + 0.26 * kh,
                                    -0.07 - 0.16 * kh),
                                 scale=(1, 0.6, 1)))  # folha na ponta
    # crista
    if cfg["crest"] == "fin":
        a, b, c = (0, 0.16, 0.06), (0, 0.16 + 0.16 * ks, -0.16), (0, 0.12, -0.30)
        head.add("membrane", tri(a, b, c))
        head.add("spike", xf(cone(0.030 * ks, 0.22 * ks, seg=8),
                             t=(0, 0.18, -0.02), rot=(-30, 0, 0)))
    elif cfg["crest"] == "crystal":
        for i, (y, z) in enumerate(((0.20, 0.05), (0.22, -0.08), (0.19, -0.20))):
            head.add("spike", xf(cone(0.045 * ks, (0.30 - 0.05 * i) * ks, seg=8),
                                 t=(0, y, z), rot=(-24 - 8 * i, 0, 0)))
    elif cfg["crest"] == "spikes":
        for i, z in enumerate((0.04, -0.08, -0.20)):
            _spike(head, "spike", (0, 0.19, z), (0.20 - 0.03 * i) * ks,
                   0.038 * ks, rot=(-34 - 10 * i, 0, 0))
            if st["runes"]:
                head.add("accent", xf(sphere(0.020, 14, 10),
                                      t=(0, 0.20, z + 0.03)))
    elif cfg["crest"] == "leaves":
        for i, z in enumerate((0.05, -0.06, -0.17)):
            head.add("spike", xf(cone(0.055 * ks, 0.20 * ks, seg=8),
                                 t=(0, 0.18, z), rot=(-36 - 10 * i, 0, 0),
                                 scale=(0.45, 1, 1)))
            head.add("accent", xf(sphere(0.024, 14, 10), t=(0.05, 0.20, z)))
    if cfg.get("halo"):
        pts = [(0.21 * math.sin(2 * math.pi * i / 18), 0.40,
                0.21 * math.cos(2 * math.pi * i / 18)) for i in range(19)]
        head.add("accent", tube(pts, [0.016] * 19, seg=8, cap_ends=False))
    jaw = head.add_child(Node("Jaw", t=(0, -0.095, 0.03)))
    jaw.add("body", xf(tbox(0.15, 0.07, 0.09, 0.05, 0.44),
                       t=(0, -0.045, 0.02), rot=(90, 0, 0)))
    jaw.add("tongue", xf(ellipsoid(0.042, 0.016, 0.19), t=(0, 0.0, 0.27)))
    jaw.add("tongue", xf(box(0.008, 0.010, 0.12), t=(0, 0.012, 0.37)))
    for s in (1, -1):
        jaw.add("bone", xf(cone(0.015, 0.085, seg=8),
                           t=(s * 0.050, -0.01, 0.42)))
        for tz in (0.34, 0.26, 0.19):
            jaw.add("bone", xf(cone(0.011, 0.045, seg=8),
                               t=(s * 0.068, -0.01, tz)))
    _spike(jaw, "spike", (0, -0.06, 0.38), 0.10 * ks, 0.026 * ks,
           rot=(140, 0, 0))
    head.add_child(Node("breathEmitter", t=(0, -0.03, 0.64)))

    _wing(m, spine, "L", kw)
    _wing(m, spine, "R", kw)
    _dragon_leg(spine, "FrontLegL", 1, True)
    _dragon_leg(spine, "FrontLegR", -1, True)
    _dragon_leg(spine, "HindLegL", 1, False)
    _dragon_leg(spine, "HindLegR", -1, False)

    # cauda articulada
    tail1 = spine.add_child(Node("Tail1", t=(0, 0.10, -0.82), rot=(-102, 0, 0)))
    tail1.add("body", cyl(0.185, 0.125, 0.56, seg=10))
    tail2 = tail1.add_child(Node("Tail2", t=(0, 0.56, 0), rot=(-8, 0, 0)))
    tail2.add("body", cyl(0.125, 0.082, 0.52, seg=10))
    tail3 = tail2.add_child(Node("Tail3", t=(0, 0.52, 0), rot=(24, 0, 0)))
    tail3.add("body", cyl(0.082, 0.028, 0.50, seg=10))
    for tail, ys, r in ((tail1, (0.12, 0.30, 0.46), 0.165),
                        (tail2, (0.12, 0.30, 0.44), 0.115),
                        (tail3, (0.12, 0.28), 0.075)):
        for y in ys:
            _spike(tail, "spike", (0, y, r - 0.03), 0.12 * ks, 0.034 * ks,
                   rot=(66, 0, 0))
    tip = cfg["tail_tip"]
    if tip == "spade":
        a, b, c, d = ((0, 0.28, 0.10), (0, 0.46, 0.02), (0, 0.28, -0.16),
                      (0, 0.38, -0.02))
        tail3.add("membrane", tri(a, b, d))
        tail3.add("membrane", tri(b, c, d))
        tail3.add("spike", xf(cone(0.030 * ks, 0.20 * ks, seg=8),
                              t=(0, 0.34, 0), rot=(0, 0, 0)))
    elif tip == "crystal":
        for tilt, h in ((0, 0.34), (-26, 0.24), (26, 0.24)):
            tail3.add("spike", xf(cone(0.05 * ks, h * ks, seg=8),
                                  t=(0, 0.30, 0), rot=(tilt, 0, tilt // 2)))
    elif tip == "leaf":
        for s in (1, -1):
            a, b, c = ((0, 0.28, 0), (s * 0.20, 0.46, 0.02), (0, 0.52, -0.04))
            tail3.add("spike", tri(a, b, c) if s > 0 else tri(a, c, b))
    elif tip == "fin":
        a, b, c = (0, 0.26, 0.12), (0, 0.48, 0.0), (0, 0.26, -0.18)
        tail3.add("membrane", tri(a, b, c))
        tail3.add("accent", xf(sphere(0.035, 14, 10), t=(0, 0.40, 0)))
    # assinatura elemental V5 (ombros/flancos, fiel a referencia)
    for s_ in (1, -1):
        if species == "glacius":  # lascas de cristal nos ombros
            for i, (dy, dz, hh) in enumerate(((0.30, 0.55, 0.34),
                                              (0.24, 0.38, 0.26),
                                              (0.26, -0.55, 0.28))):
                _spike(spine, "spike", (s_ * 0.20, dy, dz), hh * ks,
                       0.055 * ks, rot=(-20, 0, -s_ * 28))
        elif species == "aetherion":  # penas douradas sobre a asa
            for i in range(5):
                spine.add("membrane", xf(
                    ellipsoid(0.05, 0.016, 0.30 - 0.03 * i),
                    t=(s_ * (0.30 + 0.11 * i), 0.42 + 0.10 * i,
                       0.10 - 0.10 * i), rot=(18, s_ * -32, s_ * 38)))
        elif species == "sylvara":  # folhas/musgo nos ombros e quadril
            for i, (dy, dz) in enumerate(((0.30, 0.52), (0.22, 0.30),
                                          (0.28, -0.55))):
                spine.add("spike", xf(ellipsoid(0.10, 0.035, 0.16),
                                      t=(s_ * 0.22, dy, dz),
                                      rot=(-24, s_ * 20, s_ * 30)))
                spine.add("accent", xf(sphere(0.028, 12, 8),
                                       t=(s_ * 0.27, dy + 0.05, dz + 0.06)))
        elif species == "noxar":  # espinhos longos de sombra nos ombros
            _spike(spine, "spike", (s_ * 0.20, 0.28, 0.52), 0.42 * ks,
                   0.045 * ks, rot=(-34, 0, -s_ * 24))
            _spike(spine, "spike", (s_ * 0.22, 0.24, -0.58), 0.34 * ks,
                   0.042 * ks, rot=(-40, 0, -s_ * 20))
        elif species == "ignar":  # placas de obsidiana nos ombros
            spine.add("dark", xf(ellipsoid(0.09, 0.16, 0.22),
                                 t=(s_ * 0.26, 0.16, 0.54),
                                 rot=(0, s_ * 14, s_ * 18)))
            spine.add("dark", xf(ellipsoid(0.08, 0.14, 0.20),
                                 t=(s_ * 0.25, 0.14, -0.58),
                                 rot=(0, s_ * -10, s_ * 16)))
    return m


# Movimento por raca: tempo/amplitude característicos (contrato intacto).
DRAGON_MOTION = {
    # pesado e ameacador: asas lentas, rugido de mandibula no santuario
    "ignar": dict(idle_t=3.6, wing=8, head_yaw=5, tail=8, jaw=7,
                  breath_t=3.6, fly_t=1.35, fly_wing=32),
    # majestoso e lento, quase estatua viva
    "glacius": dict(idle_t=4.4, wing=6, head_yaw=4, tail=6, jaw=2,
                    breath_t=4.4, fly_t=1.45, fly_wing=30),
    # sinuoso: cabeca varre, cauda chicoteia
    "noxar": dict(idle_t=3.0, wing=10, head_yaw=14, tail=16, jaw=4,
                  breath_t=3.0, fly_t=1.05, fly_wing=38),
    # suave e vivo, como vento na floresta
    "sylvara": dict(idle_t=3.2, wing=12, head_yaw=10, tail=12, jaw=2,
                    breath_t=3.2, fly_t=1.0, fly_wing=40),
    # gracioso, asas altas e amplas
    "aetherion": dict(idle_t=3.8, wing=15, head_yaw=7, tail=10, jaw=3,
                      breath_t=3.8, fly_t=1.25, fly_wing=42),
}


def add_dragon_anims(m, species="ignar"):
    mo = DRAGON_MOTION.get(species, DRAGON_MOTION["ignar"])
    T5 = [0, 0.25, 0.5, 0.75, 1.0]

    def tt(dur):
        return [t * dur for t in T5]

    it = mo["idle_t"]
    anim(m, "idle", {
        "Neck1": ("rotation", osc(tt(it), 3.5, 0, -math.pi / 2, 3.5)),
        "Neck2": ("rotation", osc(tt(it), 3.0, 0, -math.pi / 2 - 0.4, 3.0)),
        "Head": ("rotation", osc(tt(it), mo["head_yaw"], 1)),
        "Jaw": ("rotation", osc(tt(it), 2.5, 0, -math.pi / 2, 2.5)),
        "Tail1": ("rotation", osc(tt(it), mo["tail"] * 0.7, 1)),
        "Tail2": ("rotation", osc(tt(it), mo["tail"] * 0.9, 1, -0.8)),
        "Tail3": ("rotation", osc(tt(it), mo["tail"] * 1.15, 1, -1.6)),
        "WingL1": ("rotation", osc(tt(it), mo["wing"] * 0.45, 2,
                                   -math.pi / 2, mo["wing"] * 0.45)),
        "WingR1": ("rotation", osc(tt(it), -mo["wing"] * 0.45, 2,
                                   -math.pi / 2, -mo["wing"] * 0.45)),
        "WingL2": ("rotation", osc(tt(it), mo["wing"] * 0.3, 2,
                                   -math.pi / 2 - 0.6, mo["wing"] * 0.3)),
        "WingR2": ("rotation", osc(tt(it), -mo["wing"] * 0.3, 2,
                                   -math.pi / 2 - 0.6, -mo["wing"] * 0.3)),
        "Spine": ("translation", osc(tt(it), 0.016, 1, -math.pi / 2, 0.016)),
    })
    anim(m, "walk", {
        "FrontLegL": ("rotation", osc(tt(1.1), -23, 0)),
        "FrontLegR": ("rotation", osc(tt(1.1), -23, 0, math.pi)),
        "HindLegL": ("rotation", osc(tt(1.1), -21, 0, math.pi)),
        "HindLegR": ("rotation", osc(tt(1.1), -21, 0)),
        "FrontShinL": ("rotation", osc(tt(1.1), 16, 0, -1.2, 16)),
        "FrontShinR": ("rotation", osc(tt(1.1), 16, 0, math.pi - 1.2, 16)),
        "HindShinL": ("rotation", osc(tt(1.1), 14, 0, math.pi - 1.2, 14)),
        "HindShinR": ("rotation", osc(tt(1.1), 14, 0, -1.2, 14)),
        "Neck1": ("rotation", osc(tt(1.1), 4.5, 0)),
        "Head": ("rotation", osc(tt(1.1), -4, 0, 0.6)),
        "Tail1": ("rotation", osc(tt(1.1), 8, 1)),
        "Tail2": ("rotation", osc(tt(1.1), 10, 1, -0.8)),
        "Spine": ("rotation", osc(tt(1.1), 2.6, 2)),
        "WingL1": ("rotation", osc(tt(1.1), 4, 2, 0, -4)),
        "WingR1": ("rotation", osc(tt(1.1), -4, 2, 0, 4)),
    })
    fly_t = tt(mo["fly_t"])
    anim(m, "fly", {
        "WingL1": ("rotation", osc(fly_t, mo["fly_wing"], 2, -math.pi / 2)),
        "WingR1": ("rotation", osc(fly_t, -mo["fly_wing"], 2, -math.pi / 2)),
        "WingL2": ("rotation", osc(fly_t, mo["fly_wing"] * 0.55, 2,
                                   -math.pi / 2 - 0.75)),
        "WingR2": ("rotation", osc(fly_t, -mo["fly_wing"] * 0.55, 2,
                                   -math.pi / 2 - 0.75)),
        "Spine": ("translation", osc(fly_t, 0.065, 1, -math.pi / 2)),
        "Neck1": ("rotation", osc(fly_t, 3.5, 0, 0.5, -5)),
        "Tail1": ("rotation", osc(fly_t, 5, 1)),
        "Tail2": ("rotation", osc(fly_t, 7, 1, -0.8)),
        "Tail3": ("rotation", osc(fly_t, 9, 1, -1.6)),
        "FrontLegL": ("rotation", _keys((0, (-42, 0, 0)), (mo["fly_t"], (-42, 0, 0)))),
        "FrontLegR": ("rotation", _keys((0, (-42, 0, 0)), (mo["fly_t"], (-42, 0, 0)))),
        "FrontShinL": ("rotation", _keys((0, (58, 0, 0)), (mo["fly_t"], (58, 0, 0)))),
        "FrontShinR": ("rotation", _keys((0, (58, 0, 0)), (mo["fly_t"], (58, 0, 0)))),
        "HindLegL": ("rotation", _keys((0, (34, 0, 0)), (mo["fly_t"], (34, 0, 0)))),
        "HindLegR": ("rotation", _keys((0, (34, 0, 0)), (mo["fly_t"], (34, 0, 0)))),
        "Jaw": ("rotation", osc(fly_t, 3, 0, 0, 3)),
    })
    anim(m, "glide", {
        "WingL1": ("rotation", osc(tt(2.4), 4.5, 2, 0, 7)),
        "WingR1": ("rotation", osc(tt(2.4), -4.5, 2, 0, -7)),
        "WingL2": ("rotation", osc(tt(2.4), 3.5, 2, -0.6, 3)),
        "WingR2": ("rotation", osc(tt(2.4), -3.5, 2, -0.6, -3)),
        "Spine": ("rotation", osc(tt(2.4), 4.5, 2)),
        "Head": ("rotation", osc(tt(2.4), 9, 1)),
        "Tail1": ("rotation", osc(tt(2.4), 7, 1)),
        "Tail2": ("rotation", osc(tt(2.4), 9, 1, -0.8)),
        "FrontLegL": ("rotation", _keys((0, (-38, 0, 0)), (2.4, (-38, 0, 0)))),
        "FrontLegR": ("rotation", _keys((0, (-38, 0, 0)), (2.4, (-38, 0, 0)))),
        "HindLegL": ("rotation", _keys((0, (30, 0, 0)), (2.4, (30, 0, 0)))),
        "HindLegR": ("rotation", _keys((0, (30, 0, 0)), (2.4, (30, 0, 0)))),
    })
    anim(m, "takeoff", {
        "Spine": ("translation", _keys((0, (0, 0, 0)), (0.3, (0, -0.15, -0.05)),
                                       (0.62, (0, 0.30, 0.18)),
                                       (1.1, (0, 0.42, 0.30)))),
        "WingL1": ("rotation", _keys((0, (0, 0, 6)), (0.3, (0, 0, 44)),
                                     (0.62, (0, 0, -40)), (1.1, (0, 0, 18)))),
        "WingR1": ("rotation", _keys((0, (0, 0, -6)), (0.3, (0, 0, -44)),
                                     (0.62, (0, 0, 40)), (1.1, (0, 0, -18)))),
        "WingL2": ("rotation", _keys((0, (0, 0, 0)), (0.3, (0, 0, 26)),
                                     (0.62, (0, 0, -22)), (1.1, (0, 0, 8)))),
        "WingR2": ("rotation", _keys((0, (0, 0, 0)), (0.3, (0, 0, -26)),
                                     (0.62, (0, 0, 22)), (1.1, (0, 0, -8)))),
        "Neck1": ("rotation", _keys((0, (0, 0, 0)), (0.3, (14, 0, 0)),
                                    (0.62, (-16, 0, 0)), (1.1, (-8, 0, 0)))),
        "FrontLegL": ("rotation", _keys((0, (0, 0, 0)), (0.3, (-24, 0, 0)),
                                        (0.62, (36, 0, 0)), (1.1, (-30, 0, 0)))),
        "FrontLegR": ("rotation", _keys((0, (0, 0, 0)), (0.3, (-24, 0, 0)),
                                        (0.62, (36, 0, 0)), (1.1, (-30, 0, 0)))),
        "HindLegL": ("rotation", _keys((0, (0, 0, 0)), (0.3, (-28, 0, 0)),
                                       (0.62, (42, 0, 0)), (1.1, (26, 0, 0)))),
        "HindLegR": ("rotation", _keys((0, (0, 0, 0)), (0.3, (-28, 0, 0)),
                                       (0.62, (42, 0, 0)), (1.1, (26, 0, 0)))),
        "Tail1": ("rotation", _keys((0, (0, 0, 0)), (0.3, (10, 0, 0)),
                                    (0.62, (-14, 0, 0)), (1.1, (-6, 0, 0)))),
    })
    anim(m, "land", {
        "Spine": ("translation", _keys((0, (0, 0.40, -0.25)),
                                       (0.45, (0, 0.22, -0.08)),
                                       (0.8, (0, -0.10, 0.04)),
                                       (1.1, (0, 0, 0)))),
        "WingL1": ("rotation", _keys((0, (0, 0, 40)), (0.45, (0, 0, 46)),
                                     (0.8, (0, 0, -16)), (1.1, (0, 0, 0)))),
        "WingR1": ("rotation", _keys((0, (0, 0, -40)), (0.45, (0, 0, -46)),
                                     (0.8, (0, 0, 16)), (1.1, (0, 0, 0)))),
        "WingL2": ("rotation", _keys((0, (0, 0, 22)), (0.8, (0, 0, -10)),
                                     (1.1, (0, 0, 0)))),
        "WingR2": ("rotation", _keys((0, (0, 0, -22)), (0.8, (0, 0, 10)),
                                     (1.1, (0, 0, 0)))),
        "Neck1": ("rotation", _keys((0, (-12, 0, 0)), (0.8, (12, 0, 0)),
                                    (1.1, (0, 0, 0)))),
        "FrontLegL": ("rotation", _keys((0, (-34, 0, 0)), (0.8, (-18, 0, 0)),
                                        (1.1, (0, 0, 0)))),
        "FrontLegR": ("rotation", _keys((0, (-34, 0, 0)), (0.8, (-18, 0, 0)),
                                        (1.1, (0, 0, 0)))),
        "HindLegL": ("rotation", _keys((0, (28, 0, 0)), (0.8, (-16, 0, 0)),
                                       (1.1, (0, 0, 0)))),
        "HindLegR": ("rotation", _keys((0, (28, 0, 0)), (0.8, (-16, 0, 0)),
                                       (1.1, (0, 0, 0)))),
        "Tail1": ("rotation", _keys((0, (-12, 0, 0)), (0.8, (8, 0, 0)),
                                    (1.1, (0, 0, 0)))),
    })
    anim(m, "attack", {
        "Neck1": ("rotation", _keys((0, (0, 0, 0)), (0.24, (-17, 0, 0)),
                                    (0.44, (24, 0, 0)), (0.62, (16, 0, 0)),
                                    (0.88, (0, 0, 0)))),
        "Neck2": ("rotation", _keys((0, (0, 0, 0)), (0.24, (-10, 0, 0)),
                                    (0.44, (12, 0, 0)), (0.88, (0, 0, 0)))),
        "Head": ("rotation", _keys((0, (0, 0, 0)), (0.24, (-12, 0, 0)),
                                   (0.44, (16, 0, 0)), (0.88, (0, 0, 0)))),
        "Jaw": ("rotation", _keys((0, (0, 0, 0)), (0.24, (30, 0, 0)),
                                  (0.44, (-4, 0, 0)), (0.58, (18, 0, 0)),
                                  (0.88, (0, 0, 0)))),
        "FrontLegR": ("rotation", _keys((0, (0, 0, 0)), (0.24, (16, 0, 0)),
                                        (0.44, (-58, 0, 0)), (0.88, (0, 0, 0)))),
        "WingL1": ("rotation", _keys((0, (0, 0, 0)), (0.44, (0, 0, 20)),
                                     (0.88, (0, 0, 0)))),
        "WingR1": ("rotation", _keys((0, (0, 0, 0)), (0.44, (0, 0, -20)),
                                     (0.88, (0, 0, 0)))),
        "Tail1": ("rotation", _keys((0, (0, 0, 0)), (0.44, (0, -16, 0)),
                                    (0.88, (0, 0, 0)))),
    })
    anim(m, "breath", {
        "Neck1": ("rotation", _keys((0, (0, 0, 0)), (0.4, (-21, 0, 0)),
                                    (0.7, (9, 0, 0)), (1.15, (12, 0, 0)),
                                    (1.55, (0, 0, 0)))),
        "Head": ("rotation", _keys((0, (0, 0, 0)), (0.4, (-19, 0, 0)),
                                   (0.7, (7, 0, 0)), (1.15, (9, 0, 0)),
                                   (1.55, (0, 0, 0)))),
        "Jaw": ("rotation", _keys((0, (0, 0, 0)), (0.4, (14, 0, 0)),
                                  (0.7, (36, 0, 0)), (1.15, (33, 0, 0)),
                                  (1.55, (0, 0, 0)))),
        "WingL1": ("rotation", _keys((0, (0, 0, 0)), (0.7, (0, 0, 24)),
                                     (1.15, (0, 0, 24)), (1.55, (0, 0, 0)))),
        "WingR1": ("rotation", _keys((0, (0, 0, 0)), (0.7, (0, 0, -24)),
                                     (1.15, (0, 0, -24)), (1.55, (0, 0, 0)))),
        "Spine": ("translation", _keys((0, (0, 0, 0)), (0.4, (0, 0.05, -0.04)),
                                       (0.7, (0, -0.03, 0.06)),
                                       (1.55, (0, 0, 0)))),
        "Tail2": ("rotation", _keys((0, (0, 0, 0)), (0.7, (0, 12, 0)),
                                    (1.55, (0, 0, 0)))),
    })
    bt = mo["breath_t"]
    anim(m, "sanctuary", {
        "WingL1": ("rotation", osc(tt(bt), mo["wing"], 2, -math.pi / 2, -2)),
        "WingR1": ("rotation", osc(tt(bt), -mo["wing"], 2, -math.pi / 2, 2)),
        "WingL2": ("rotation", osc(tt(bt), mo["wing"] * 0.65, 2,
                                   -math.pi / 2 - 0.6, -4)),
        "WingR2": ("rotation", osc(tt(bt), -mo["wing"] * 0.65, 2,
                                   -math.pi / 2 - 0.6, 4)),
        "Neck1": ("rotation", osc(tt(bt), 7, 0, -math.pi / 2, 9)),
        "Neck2": ("rotation", osc(tt(bt), 5, 0, -math.pi / 2 - 0.4, 6)),
        "Head": ("rotation", osc(tt(bt), mo["head_yaw"], 1, -0.5)),
        # rugido/respiracao elemental: mandibula abre no pico do ciclo
        "Jaw": ("rotation", _keys((0, (2, 0, 0)),
                                  (bt * 0.55, (2, 0, 0)),
                                  (bt * 0.72, (mo["jaw"] * 3.2, 0, 0)),
                                  (bt * 0.88, (mo["jaw"] * 2.4, 0, 0)),
                                  (bt, (2, 0, 0)))),
        "Tail1": ("rotation", osc(tt(bt), mo["tail"], 1)),
        "Tail2": ("rotation", osc(tt(bt), mo["tail"] * 1.2, 1, -0.8)),
        "Tail3": ("rotation", osc(tt(bt), mo["tail"] * 1.45, 1, -1.6)),
        "Spine": ("translation", osc(tt(bt), 0.02, 1, -math.pi / 2, 0.02)),
    })


# --------------------------------------------------------------------------
# Leitura de GLB (validação + previews) — reparseia o arquivo gerado
# --------------------------------------------------------------------------

_DTYPES = {5126: np.float32, 5123: np.uint16, 5125: np.uint32,
           5121: np.uint8, 5122: np.int16, 5120: np.int8}
_TYPE_SIZE = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def parse_glb(path):
    data = Path(path).read_bytes()
    assert len(data) >= 20, "arquivo curto demais"
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "magic glTF inválido"
    assert version == 2, f"versão glTF {version} != 2"
    assert length == len(data), "comprimento do header != arquivo"
    off = 12
    gltf = bin_chunk = None
    while off < len(data):
        clen, ctype = struct.unpack_from("<II", data, off)
        chunk = data[off + 8:off + 8 + clen]
        assert len(chunk) == clen, "chunk truncado"
        if ctype == 0x4E4F534A:
            gltf = json.loads(chunk)
        elif ctype == 0x004E4942:
            bin_chunk = chunk
        off += 8 + clen
    assert gltf is not None and bin_chunk is not None, "faltam chunks"
    return gltf, bin_chunk, data


def read_accessor(gltf, bin_chunk, idx):
    acc = gltf["accessors"][idx]
    view = gltf["bufferViews"][acc["bufferView"]]
    dtype = _DTYPES[acc["componentType"]]
    ncomp = _TYPE_SIZE[acc["type"]]
    start = view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    count = acc["count"] * ncomp
    arr = np.frombuffer(bin_chunk, dtype=dtype, count=count, offset=start)
    return arr.reshape(acc["count"], ncomp)


def node_world_matrices(gltf):
    """Matriz 4x4 de mundo por nó (pose de repouso)."""
    mats = [None] * len(gltf["nodes"])

    def visit(idx, parent):
        node = gltf["nodes"][idx]
        local = np.eye(4)
        if "rotation" in node:
            local[:3, :3] = matrix_from_quat(np.array(node["rotation"]))
        if "scale" in node:
            local[:3, :3] = local[:3, :3] @ np.diag(node["scale"])
        local[:3, 3] = node.get("translation", [0, 0, 0])
        mats[idx] = parent @ local
        for child in node.get("children", []):
            visit(child, mats[idx])

    for root in gltf["scenes"][gltf.get("scene", 0)]["nodes"]:
        visit(root, np.eye(4))
    return mats


def glb_triangles(gltf, bin_chunk, with_uv=False):
    """(vértices Nx3x3, cores Nx3 sRGB, double Nx bool[, uvs, imagens])."""
    mats = node_world_matrices(gltf)
    tris, colors, doubles, uvs, img_idx, vnormals = [], [], [], [], [], []
    for i, node in enumerate(gltf["nodes"]):
        if "mesh" not in node:
            continue
        for prim in gltf["meshes"][node["mesh"]]["primitives"]:
            pos = read_accessor(gltf, bin_chunk,
                                prim["attributes"]["POSITION"]).astype(float)
            idx = read_accessor(gltf, bin_chunk, prim["indices"]).reshape(-1)
            world = (mats[i][:3, :3] @ pos.T).T + mats[i][:3, 3]
            mat = gltf["materials"][prim["material"]]
            base = mat["pbrMetallicRoughness"]["baseColorFactor"][:3]
            emis = mat.get("emissiveFactor", [0, 0, 0])
            col = np.array([linear_to_srgb(min(1.0, base[k] + emis[k] * 0.55))
                            for k in range(3)])
            t = world[idx.reshape(-1, 3)]
            tris.append(t)
            colors.append(np.tile(col, (len(t), 1)))
            doubles.append(np.full(len(t), bool(mat.get("doubleSided"))))
            if with_uv:
                if "TEXCOORD_0" in prim["attributes"]:
                    uv = read_accessor(
                        gltf, bin_chunk,
                        prim["attributes"]["TEXCOORD_0"]).astype(float)
                    uvs.append(uv[idx.reshape(-1, 3)])
                else:
                    uvs.append(np.zeros((len(t), 3, 2)))
                nor = read_accessor(gltf, bin_chunk,
                                    prim["attributes"]["NORMAL"]).astype(float)
                nworld = (mats[i][:3, :3] @ nor.T).T
                nworld /= np.maximum(
                    np.linalg.norm(nworld, axis=1, keepdims=True), 1e-12)
                vnormals.append(nworld[idx.reshape(-1, 3)])
                pbr = mat["pbrMetallicRoughness"]
                if "baseColorTexture" in pbr:
                    tex = gltf["textures"][pbr["baseColorTexture"]["index"]]
                    img_idx.append(np.full(len(t), tex["source"]))
                else:
                    img_idx.append(np.full(len(t), -1))
    out = (np.vstack(tris), np.vstack(colors), np.concatenate(doubles))
    if with_uv:
        out += (np.vstack(uvs), np.concatenate(img_idx), np.vstack(vnormals))
    return out


REQUIRED = {
    "hero": (["Hips", "Spine2", "Head", "LeftHand", "RightHand",
              "LeftFoot", "RightFoot"],
             ["weapon_r", "weapon_l", "shield_l", "helm", "cape",
              "mount_seat"],
             ["idle", "walk", "run", "attack", "skill", "defend", "hit",
              "victory", "death"],
             ["idle", "walk", "run", "defend", "victory"]),
    "npc": (["Hips", "Spine2", "Head", "LeftHand", "RightHand",
             "LeftFoot", "RightFoot"],
            ["weapon_r", "weapon_l", "shield_l", "helm", "cape",
             "mount_seat"],
            ["idle", "walk", "interact"],
            ["idle", "walk", "interact"]),
    "dragon": (["Spine", "Neck1", "Neck2", "Head", "Jaw", "WingL1", "WingR1",
                "WingL2", "WingR2", "Tail1", "Tail2", "Tail3",
                "FrontLegL", "FrontLegR", "HindLegL", "HindLegR"],
               ["dragonSaddleAnchor", "breathEmitter"],
               ["idle", "walk", "fly", "glide", "takeoff", "land",
                "attack", "breath", "sanctuary"],
               ["idle", "walk", "fly", "glide", "sanctuary"]),
}


def validate_glb(path, category):
    """Retorna (ok, linha_de_resumo, bbox_min, bbox_max)."""
    errors = []
    gltf, bin_chunk, data = parse_glb(path)
    names = [n.get("name", "") for n in gltf["nodes"]]
    bones, sockets, anims_req, loops = REQUIRED[category]
    for req in bones + sockets:
        if req not in names:
            errors.append(f"nó ausente: {req}")
    anim_names = [a["name"] for a in gltf.get("animations", [])]
    for req in anims_req:
        if req not in anim_names:
            errors.append(f"animação ausente: {req}")
    # integridade de accessors/índices/canais
    buf_len = gltf["buffers"][0]["byteLength"]
    if buf_len > len(bin_chunk):
        errors.append("buffers[0].byteLength > chunk BIN")
    for view in gltf["bufferViews"]:
        if view.get("byteOffset", 0) + view["byteLength"] > len(bin_chunk):
            errors.append("bufferView fora do BIN")
            break
    for mesh in gltf["meshes"]:
        for prim in mesh["primitives"]:
            npos = gltf["accessors"][prim["attributes"]["POSITION"]]["count"]
            idx = read_accessor(gltf, bin_chunk, prim["indices"])
            if len(idx) and int(idx.max()) >= npos:
                errors.append("índice fora do intervalo")
    for a in gltf.get("animations", []):
        for ch in a["channels"]:
            if not (0 <= ch["target"]["node"] < len(gltf["nodes"])):
                errors.append(f"canal inválido em {a['name']}")
        if a["name"] in loops:  # loop fecha: 1º == último keyframe
            for s in a["samplers"]:
                vals = read_accessor(gltf, bin_chunk, s["output"])
                if not np.allclose(vals[0], vals[-1], atol=1e-5):
                    errors.append(f"loop {a['name']} não fecha")
                    break
    tris, _, _ = glb_triangles(gltf, bin_chunk)
    verts = tris.reshape(-1, 3)
    bmin, bmax = verts.min(axis=0), verts.max(axis=0)
    size_kb = len(data) / 1024
    if len(data) >= 1536 * 1024:
        errors.append("arquivo >= 1,5 MB")
    sha = hashlib.sha256(data).hexdigest()[:12]
    summary = (f"{path.name:24s} {size_kb:7.1f} KB  nós={len(names):3d} "
               f"meshes={len(gltf['meshes']):3d} "
               f"mats={len(gltf['materials']):2d} "
               f"anims={len(anim_names)} tris={len(tris):5d} "
               f"bbox=({bmin[0]:+.2f},{bmin[1]:+.2f},{bmin[2]:+.2f}).."
               f"({bmax[0]:+.2f},{bmax[1]:+.2f},{bmax[2]:+.2f}) "
               f"sha={sha}")
    if errors:
        summary += "  ERROS: " + "; ".join(errors)
    return not errors, summary, bmin, bmax


# --------------------------------------------------------------------------
# Previews PNG (projeção ortográfica 3/4, painter's algorithm).
# PIL é usado só aqui; a geração dos .glb usa apenas stdlib + numpy.
# --------------------------------------------------------------------------

def _load_glb_images(gltf, bin_chunk):
    import io
    from PIL import Image
    imgs = []
    for img in gltf.get("images", []):
        view = gltf["bufferViews"][img["bufferView"]]
        start = view.get("byteOffset", 0)
        raw = bin_chunk[start:start + view["byteLength"]]
        imgs.append(np.asarray(
            Image.open(io.BytesIO(raw)).convert("RGB"), float) / 255.0)
    return imgs


def render_preview(path, w, h, azimuth=-32, elevation=16, focus=None):
    """Preview com textura amostrada, 3 luzes, sombra de contato e
    supersampling 2x. focus=(centro, raio) para close-ups."""
    from PIL import Image, ImageDraw, ImageFilter
    ss = 1.5
    W, H = int(w * ss), int(h * ss)
    gltf, bin_chunk, _ = parse_glb(path)
    tris, colors, doubles, uvs, img_idx, vnormals = glb_triangles(
        gltf, bin_chunk, with_uv=True)
    images = _load_glb_images(gltf, bin_chunk)
    # cor por triângulo = baseColorFactor x textura no centroide do UV
    if images:
        cent = uvs.mean(axis=1)
        for ii, img in enumerate(images):
            sel = img_idx == ii
            if not sel.any():
                continue
            ih, iw = img.shape[:2]
            px = (np.mod(cent[sel, 0], 1.0) * (iw - 1)).astype(int)
            py = (np.mod(cent[sel, 1], 1.0) * (ih - 1)).astype(int)
            colors[sel] = colors[sel] * img[py, px]
    az, el = math.radians(azimuth), math.radians(elevation)
    cam = np.array([math.sin(az) * math.cos(el), math.sin(el),
                    math.cos(az) * math.cos(el)])
    right = np.cross(np.array([0.0, 1.0, 0.0]), cam)
    right /= np.linalg.norm(right)
    up = np.cross(cam, right)
    verts = tris.reshape(-1, 3)
    if focus is not None:
        center, radius = np.array(focus[0], float), focus[1]
        sx = np.array([-radius, radius])
        sy = np.array([-radius * H / W, radius * H / W])
        cx = W / 2 - (center @ right) * (W / (2 * radius))
        cy = H / 2 + (center @ up) * (W / (2 * radius))
        scale = W / (2 * radius)
    else:
        sx, sy = verts @ right, verts @ up
        margin = 30 * ss
        scale = min((W - 2 * margin) / max(1e-6, sx.max() - sx.min()),
                    (H - 2 * margin) / max(1e-6, sy.max() - sy.min()))
        cx = W / 2 - scale * (sx.min() + sx.max()) / 2
        cy = H / 2 + scale * (sy.min() + sy.max()) / 2
    proj = np.stack([tris @ right * scale + cx,
                     -(tris @ up) * scale + cy], axis=-1)
    depth = (tris @ cam).mean(axis=1)
    normals = vnormals.mean(axis=1)
    ln = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = normals / np.maximum(ln, 1e-12)
    facing = normals @ cam
    normals[doubles & (facing < 0)] *= -1
    key = cam + np.array([0.55, 0.85, 0.25])
    key /= np.linalg.norm(key)
    fill = cam + np.array([-0.8, 0.15, -0.1])
    fill /= np.linalg.norm(fill)
    rim = np.array([-cam[0], 0.55, -cam[2]])
    rim /= np.linalg.norm(rim)
    shade = (0.20
             + 0.78 * np.clip(normals @ key, 0, 1) ** 1.15
             + 0.24 * np.clip(normals @ fill, 0, 1)
             + 0.34 * np.clip(normals @ rim, 0, 1) ** 2)
    # fundo em gradiente neutro quente (salão) + vinheta leve
    grad = np.linspace(0, 1, H)[:, None]
    bg = np.zeros((H, W, 3), np.uint8)
    top = np.array([18, 8, 14], float)   # V4: fundo do lobby (escuro/vermelho)
    bottom = np.array([46, 20, 22], float)
    bg[:] = (top[None, None, :] * (1 - grad[..., None])
             + bottom[None, None, :] * grad[..., None]).astype(np.uint8)
    img = Image.fromarray(bg)
    draw = ImageDraw.Draw(img, "RGBA")
    if focus is None:  # sombra de contato elíptica sob o modelo
        ground_y = cy
        span = (sx.max() - sx.min()) * scale * 0.42
        shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        sd.ellipse([W / 2 - span, ground_y - 14 * ss,
                    W / 2 + span, ground_y + 14 * ss], fill=(0, 0, 0, 120))
        img.paste(Image.alpha_composite(
            img.convert("RGBA"),
            shadow.filter(ImageFilter.GaussianBlur(10 * ss))).convert("RGB"),
            (0, 0))
        draw = ImageDraw.Draw(img, "RGBA")
    # Rasterização por pixel: interpola normal e UV (sombreamento suave
    # igual ao jogo, não cor chapada por triângulo).
    frame = np.asarray(img, float) / 255.0
    zbuf = np.full((H, W), -1e9)
    tri_depth = tris @ cam
    order = np.argsort(depth)
    for i in order:
        if not doubles[i] and facing[i] <= 0:
            continue
        pts = proj[i]
        x0, x1 = int(max(0, np.floor(pts[:, 0].min()))), \
            int(min(W - 1, np.ceil(pts[:, 0].max())))
        y0, y1 = int(max(0, np.floor(pts[:, 1].min()))), \
            int(min(H - 1, np.ceil(pts[:, 1].max())))
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        (ax, ay), (bx, by), (cx2, cy2) = pts
        den = (by - cy2) * (ax - cx2) + (cx2 - bx) * (ay - cy2)
        if abs(den) < 1e-9:
            continue
        wa = ((by - cy2) * (gx - cx2) + (cx2 - bx) * (gy - cy2)) / den
        wb = ((cy2 - ay) * (gx - cx2) + (ax - cx2) * (gy - cy2)) / den
        wc = 1 - wa - wb
        inside = (wa >= -0.001) & (wb >= -0.001) & (wc >= -0.001)
        if not inside.any():
            continue
        z = wa * tri_depth[i, 0] + wb * tri_depth[i, 1] \
            + wc * tri_depth[i, 2]
        region = zbuf[y0:y1 + 1, x0:x1 + 1]
        take = inside & (z > region)
        if not take.any():
            continue
        nrm = (wa[..., None] * vnormals[i, 0]
               + wb[..., None] * vnormals[i, 1]
               + wc[..., None] * vnormals[i, 2])
        if doubles[i]:
            flip = (nrm @ cam) < 0
            nrm[flip] *= -1
        nrm /= np.maximum(np.linalg.norm(nrm, axis=-1, keepdims=True),
                          1e-12)
        sh = (0.20 + 0.78 * np.clip(nrm @ key, 0, 1) ** 1.15
              + 0.24 * np.clip(nrm @ fill, 0, 1)
              + 0.34 * np.clip(nrm @ rim, 0, 1) ** 2)
        col = np.tile(colors[i], (y1 - y0 + 1, x1 - x0 + 1, 1))
        ii = img_idx[i]
        if ii >= 0 and images:
            tex = images[ii]
            ih, iw = tex.shape[:2]
            u = wa * uvs[i, 0, 0] + wb * uvs[i, 1, 0] + wc * uvs[i, 2, 0]
            v = wa * uvs[i, 0, 1] + wb * uvs[i, 1, 1] + wc * uvs[i, 2, 1]
            # cor base já inclui textura no centroide; corrige p/ pixel
            px = (np.mod(u, 1.0) * (iw - 1)).astype(int)
            py = (np.mod(v, 1.0) * (ih - 1)).astype(int)
            cent = uvs[i].mean(axis=0)
            cpx = int(np.mod(cent[0], 1.0) * (iw - 1))
            cpy = int(np.mod(cent[1], 1.0) * (ih - 1))
            col = col * tex[py, px] / np.maximum(tex[cpy, cpx], 0.05)
        lin = np.where(col <= 0.04045, col / 12.92,
                       ((col + 0.055) / 1.055) ** 2.4)
        lit = lin * sh[..., None] * 1.15
        lit = lit * (2.51 * lit + 0.03) / (lit * (2.43 * lit + 0.59) + 0.14)
        lit = np.where(lit <= 0.0031308, lit * 12.92,
                       1.055 * np.clip(lit, 0, 1) ** (1 / 2.4) - 0.055)
        patch = frame[y0:y1 + 1, x0:x1 + 1]
        patch[take] = np.clip(lit[take], 0, 1)
        region[take] = z[take]
    img = Image.fromarray((np.clip(frame, 0, 1) * 255).astype(np.uint8))
    return img.resize((w, h), Image.LANCZOS)


def make_sheet(items, cols, cell_w, cell_h, out_path, azimuth, elevation):
    from PIL import Image, ImageDraw
    rows = math.ceil(len(items) / cols)
    sheet = Image.new("RGB", (cols * cell_w, rows * (cell_h + 22)),
                      (20, 22, 28))
    draw = ImageDraw.Draw(sheet)
    for i, (label, path) in enumerate(items):
        r, c = divmod(i, cols)
        img = render_preview(path, cell_w, cell_h, azimuth, elevation)
        sheet.paste(img, (c * cell_w, r * (cell_h + 22) + 22))
        draw.text((c * cell_w + 10, r * (cell_h + 22) + 6), label,
                  fill=(226, 232, 240))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path)
    return out_path


# --------------------------------------------------------------------------
# Catálogo e ponto de entrada
# --------------------------------------------------------------------------

def catalog():
    """(caminho relativo a public/models, categoria, construtor)"""
    items = []
    for fn in (hero_kael, hero_lunara, hero_morvan, hero_ryker, hero_theron):
        items.append((f"heroes/{fn.__name__[5:]}.glb", "hero", fn))
    for species in DRAGONS:
        for stage in ("base", "adulto", "ancestral"):
            suffix = "" if stage == "base" else f"_{stage}"
            items.append((f"dragons/{species}{suffix}.glb", "dragon",
                          (lambda s, st: lambda: build_dragon(s, st))(
                              species, stage)))
    for fn in (npc_forja, npc_mercador, npc_missoes, npc_zaap, npc_guia,
               npc_aliado):
        items.append((f"npcs/{fn.__name__[4:]}.glb", "npc", fn))
    return items


def build_model(category, builder, species=None):
    model = builder()
    if category == "hero":
        add_humanoid_anims(model)
    elif category == "npc":
        add_humanoid_anims(model, npc=True)
    else:
        add_dragon_anims(model, species or "ignar")
    return model


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--no-previews", action="store_true")
    ap.add_argument("--validate-only", action="store_true",
                    help="não regenera; só reparseia e valida os .glb")
    ap.add_argument("--previews-dir", type=Path, default=None)
    args = ap.parse_args()

    project = Path(__file__).resolve().parents[1]
    models_dir = project / "public" / "models"
    previews_dir = args.previews_dir or (project.parent / "previews")
    items = catalog()

    if not args.validate_only:
        for rel, category, builder in items:
            sp = Path(rel).stem.split('_')[0] if category == 'dragon' else None
            write_glb(build_model(category, builder, sp), models_dir / rel)
        print(f"Gerados {len(items)} modelos em {models_dir}")

    print("\nValidação (reparse de cada .glb):")
    all_ok = True
    for rel, category, _ in items:
        ok, summary, _, _ = validate_glb(models_dir / rel, category)
        all_ok &= ok
        print(("OK  " if ok else "FALHA ") + summary)
    print("Validação:", "TODOS OK" if all_ok else "HÁ ERROS")

    if not args.no_previews and not args.validate_only:
        heroes = [(Path(r).stem, models_dir / r) for r, c, _ in items
                  if c == "hero"]
        dragons = [(s, models_dir / f"dragons/{s}.glb") for s in DRAGONS]
        npcs = [(Path(r).stem, models_dir / r) for r, c, _ in items
                if c == "npc"]
        variantes = [(f"{s}_{st}", models_dir / f"dragons/{s}_{st}.glb")
                     for st in ("adulto", "ancestral") for s in DRAGONS]
        sheets = [
            make_sheet(heroes, 5, 380, 540, previews_dir / "heroes.png",
                       0, 5),  # frontal, como no lobby
            make_sheet(dragons, 5, 520, 430, previews_dir / "dragoes.png",
                       -38, 20),
            make_sheet(npcs, 6, 330, 480, previews_dir / "npcs.png",
                       0, 5),
            make_sheet(variantes, 5, 520, 410,
                       previews_dir / "dragoes-variantes.png", -38, 20),
        ]
        kael = models_dir / "heroes/kael.glb"
        sheets.append(render_preview(kael, 760, 980, 0, 5))
        sheets[-1].save(previews_dir / "kael.png")
        lunara = models_dir / "heroes/lunara.glb"
        render_preview(lunara, 760, 1100, 0, 5).save(
            previews_dir / "lunara-lobby.png")
        sheets.append(render_preview(kael, 760, 760, -14, 8,
                                     focus=((0, 1.55, 0), 0.42)))
        sheets[-1].save(previews_dir / "kael-close.png")
        ignar = models_dir / "dragons/ignar_ancestral.glb"
        sheets.append(render_preview(ignar, 980, 760, -38, 18))
        sheets[-1].save(previews_dir / "dragao-close.png")
        sheets.append(render_preview(ignar, 760, 760, -30, 14,
                                     focus=((0, 1.35, 0.85), 0.55)))
        sheets[-1].save(previews_dir / "dragao-cabeca-close.png")
        print("\nPreviews em", previews_dir)
    return 0 if all_ok else 1


if __name__ == "__main__":
    sys.exit(main())
