import * as THREE from 'three';
import type { MapDefinition, MapId } from '../../types/game';
import type { ProceduralTexturePack } from './materials';

export type MapCourtyardQuality = 'high' | 'balanced' | 'mobile_eco';

export interface MapCourtyardBudget {
  pavingSlabs: number;
  stonework: number;
  groundPatches: number;
  mushrooms: number;
  urns: number;
  fallenColumns: number;
  banners: number;
  totalInstances: number;
  drawCalls: number;
}

export interface MapCourtyardPalette {
  pavingA: number;
  pavingB: number;
  trim: number;
  patchA: number;
  patchB: number;
  mushroom: number;
  urn: number;
  accent: number;
  secondary: number;
}

export interface MapCourtyardObstacleCoord {
  x: number;
  z: number;
  r: number;
}

export interface BuildMapCourtyardStyleOptions {
  map: MapDefinition;
  arenaSize: number;
  quality: MapCourtyardQuality;
  seed: number;
  palette: {
    accentNum: number;
    secondaryNum: number;
  };
  textures: ProceduralTexturePack;
  obstacles: MapCourtyardObstacleCoord[];
  castShadows: boolean;
}

export interface MapCourtyardStyleHandle {
  group: THREE.Group;
  budget: MapCourtyardBudget;
  palette: MapCourtyardPalette;
  instanceCount: number;
  drawCalls: number;
  dispose: () => void;
}

const BASE_PALETTES: Record<MapId, Omit<MapCourtyardPalette, 'accent' | 'secondary'>> = {
  cursed_forest: {
    pavingA: 0x4b4266,
    pavingB: 0x6b5a8f,
    trim: 0xd4a24a,
    patchA: 0x358a4d,
    patchB: 0x7c3aed,
    mushroom: 0xa855f7,
    urn: 0x6d5a7a,
  },
  eldoria_ruins: {
    pavingA: 0x5b4a68,
    pavingB: 0x7d688d,
    trim: 0xd97706,
    patchA: 0x72852e,
    patchB: 0x8b5cf6,
    mushroom: 0xc084fc,
    urn: 0x8a6d4f,
  },
  abyssal_cavern: {
    pavingA: 0x2d4a68,
    pavingB: 0x47779c,
    trim: 0x38bdf8,
    patchA: 0x1f7a78,
    patchB: 0x2563eb,
    mushroom: 0x38bdf8,
    urn: 0x4b6478,
  },
  deep_dungeon: {
    pavingA: 0x56303e,
    pavingB: 0x7a4658,
    trim: 0xdc2626,
    patchA: 0x6d2436,
    patchB: 0x7c3aed,
    mushroom: 0xf43f5e,
    urn: 0x775044,
  },
  lost_volcano: {
    pavingA: 0x5a3428,
    pavingB: 0x83503a,
    trim: 0xf97316,
    patchA: 0x8a3b1d,
    patchB: 0x5f6b2f,
    mushroom: 0xfb923c,
    urn: 0x7a4a34,
  },
  frozen_valley: {
    pavingA: 0x6f93ad,
    pavingB: 0xa8c9dc,
    trim: 0x60a5fa,
    patchA: 0x4d8fb8,
    patchB: 0x7dd3fc,
    mushroom: 0x67e8f9,
    urn: 0x7d94a8,
  },
  shadow_forest: {
    pavingA: 0x3d2b63,
    pavingB: 0x5f4494,
    trim: 0xa855f7,
    patchA: 0x4c2a85,
    patchB: 0x1f7a68,
    mushroom: 0xc084fc,
    urn: 0x5c4a78,
  },
  ancestral_forest: {
    pavingA: 0x40584a,
    pavingB: 0x66806a,
    trim: 0xd4a24a,
    patchA: 0x2e8b57,
    patchB: 0x84cc16,
    mushroom: 0x34d399,
    urn: 0x77684d,
  },
  celestial_temple: {
    pavingA: 0x77684d,
    pavingB: 0xa38a62,
    trim: 0xf59e0b,
    patchA: 0x7a7a35,
    patchB: 0xd97706,
    mushroom: 0xfbbf24,
    urn: 0x9a7a4f,
  },
};

/**
 * Orçamento da camada decorativa aprovada nas prévias de mapa.
 * Tudo é instanciado: mesmo no preset alto são apenas 9 draw calls novos,
 * sem luzes adicionais e sem objetos com colisão/jogabilidade.
 */
export function resolveMapCourtyardBudget(
  quality: MapCourtyardQuality,
  arenaSize = 68.75
): MapCourtyardBudget {
  const arenaScale = THREE.MathUtils.clamp(arenaSize / 68.75, 0.82, 1.45);
  const edgeScale = Math.sqrt(arenaScale);
  const base =
    quality === 'mobile_eco'
      ? {
          pavingSlabs: 112,
          stonework: 112,
          groundPatches: 20,
          mushrooms: 12,
          urns: 14,
          fallenColumns: 10,
          banners: 8,
        }
      : quality === 'balanced'
        ? {
            pavingSlabs: 160,
            stonework: 144,
            groundPatches: 28,
            mushrooms: 18,
            urns: 20,
            fallenColumns: 14,
            banners: 12,
          }
        : {
            pavingSlabs: 216,
            stonework: 176,
            groundPatches: 36,
            mushrooms: 26,
            urns: 28,
            fallenColumns: 20,
            banners: 16,
          };

  const pavingSlabs = Math.round(base.pavingSlabs * arenaScale);
  const stonework = Math.round(base.stonework * edgeScale);
  const groundPatches = Math.round(base.groundPatches * arenaScale);
  const mushrooms = Math.round(base.mushrooms * arenaScale);
  const urns = Math.round(base.urns * edgeScale);
  const fallenColumns = Math.round(base.fallenColumns * edgeScale);
  const banners = Math.round(base.banners * edgeScale);

  return {
    pavingSlabs,
    stonework,
    groundPatches,
    mushrooms,
    urns,
    fallenColumns,
    banners,
    totalInstances:
      pavingSlabs +
      stonework +
      groundPatches +
      mushrooms * 2 +
      urns +
      fallenColumns +
      banners * 2,
    drawCalls: 9,
  };
}

export function resolveMapCourtyardPalette(
  mapId: MapId,
  accentHex?: number,
  secondaryHex?: number
): MapCourtyardPalette {
  const base = BASE_PALETTES[mapId];
  return {
    ...base,
    accent: accentHex ?? base.mushroom,
    secondary: secondaryHex ?? base.patchB,
  };
}

function seededRand(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashText(text: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

interface StoneworkTransform {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
  color: THREE.Color;
}

/**
 * Aplica nos mapas o estilo das prévias aprovadas: pátio calçado com lajes
 * irregulares e juntas visíveis, bordas de pedra, escadas/terraços externos,
 * manchas vivas de grama/musgo e props por bioma (cogumelos, urnas, colunas
 * caídas e estandartes). A camada é só visual: não altera colisão, HUD,
 * lobby, palco dos ovos nem regras de batalha.
 */
export function buildMapCourtyardStyle3D(
  options: BuildMapCourtyardStyleOptions
): MapCourtyardStyleHandle {
  const { map, arenaSize, quality, textures, obstacles, castShadows } = options;
  const budget = resolveMapCourtyardBudget(quality, arenaSize);
  const palette = resolveMapCourtyardPalette(
    map.id,
    options.palette.accentNum,
    options.palette.secondaryNum
  );
  const group = new THREE.Group();
  group.name = `map_courtyard_style_${map.id}`;

  const rand = seededRand(options.seed ^ hashText(map.id));
  const halfArena = arenaSize * 0.5;
  const isEco = quality === 'mobile_eco';
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const colorA = new THREE.Color();
  const colorB = new THREE.Color();

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(geo: T): T => {
    geos.push(geo);
    return geo;
  };
  const trackMat = <T extends THREE.Material>(mat: T): T => {
    mats.push(mat);
    return mat;
  };

  const variedColor = (
    hexA: number,
    hexB: number,
    mixAmount = rand(),
    brightness = 0.9 + rand() * 0.22
  ): THREE.Color => {
    colorA.setHex(hexA);
    colorB.setHex(hexB);
    return tint.copy(colorA).lerp(colorB, THREE.MathUtils.clamp(mixAmount, 0, 1)).multiplyScalar(brightness);
  };

  const finishInstanced = (mesh: THREE.InstancedMesh): THREE.InstancedMesh => {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };

  const setInstance = (
    mesh: THREE.InstancedMesh,
    index: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
    color: THREE.Color
  ) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.setColorAt(index, color);
  };

  const clampToArena = (value: number, margin: number) =>
    THREE.MathUtils.clamp(value, -halfArena + margin, halfArena - margin);

  const pointNearObstacle = (minPad: number, maxPad: number): { x: number; z: number } | null => {
    if (obstacles.length === 0) return null;
    const obstacle = obstacles[Math.floor(rand() * obstacles.length)];
    const angle = rand() * Math.PI * 2;
    const dist = obstacle.r + minPad + rand() * Math.max(0.1, maxPad - minPad);
    return {
      x: clampToArena(obstacle.x + Math.cos(angle) * dist, 1.1),
      z: clampToArena(obstacle.z + Math.sin(angle) * dist, 1.1),
    };
  };

  const randomArenaPoint = (margin = 2): { x: number; z: number } => ({
    x: (rand() * 2 - 1) * Math.max(4, halfArena - margin),
    z: (rand() * 2 - 1) * Math.max(4, halfArena - margin),
  });

  const keepOutsideCenter = (point: { x: number; z: number }, radius = 8.4) => {
    const dist = Math.hypot(point.x, point.z);
    if (dist >= radius) return point;
    const angle = dist > 0.001 ? Math.atan2(point.z, point.x) : rand() * Math.PI * 2;
    return {
      x: clampToArena(Math.cos(angle) * (radius + rand() * 2.2), 1.4),
      z: clampToArena(Math.sin(angle) * (radius + rand() * 2.2), 1.4),
    };
  };

  // ---------------------------------------------------------------------------
  // 1. Lajes irregulares do pátio/caminhos (juntas aparecem nos vãos)
  // ---------------------------------------------------------------------------
  const slabGeo = trackGeo(new THREE.CylinderGeometry(0.56, 0.62, 0.07, 9, 1));
  const slabMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: textures.stoneBump,
      bumpScale: 0.07,
      roughness: 0.72,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const slabMesh = new THREE.InstancedMesh(slabGeo, slabMat, budget.pavingSlabs);
  slabMesh.name = 'courtyard_paving_slabs';
  slabMesh.receiveShadow = true;

  for (let i = 0; i < budget.pavingSlabs; i++) {
    const mode = i % 10;
    let x = 0;
    let z = 0;

    if (mode < 4) {
      // Caminhos cardeais largos, como o pátio da prévia do castelo.
      const alongRaw = (rand() * 2 - 1) * Math.max(8, halfArena - 2.4);
      const along = Math.abs(alongRaw) < 8.6
        ? Math.sign(alongRaw || (rand() > 0.5 ? 1 : -1)) * (8.6 + rand() * 3)
        : alongRaw;
      const lateral = (rand() * 2 - 1) * 2.45;
      if (i % 2 === 0) {
        x = lateral;
        z = along;
      } else {
        x = along;
        z = lateral;
      }
    } else if (mode < 7) {
      // Anel calçado ao redor do selo central.
      const angle = rand() * Math.PI * 2;
      const radius = 10.4 + rand() * Math.max(4, Math.min(19, halfArena - 12));
      x = Math.cos(angle) * radius + (rand() - 0.5) * 1.4;
      z = Math.sin(angle) * radius + (rand() - 0.5) * 1.4;
    } else {
      const point = keepOutsideCenter(randomArenaPoint(2.2));
      x = point.x;
      z = point.z;
    }

    x = clampToArena(x, 1.2);
    z = clampToArena(z, 1.2);
    const trimMix = i % 13 === 0 ? 0.12 : 0;
    const color = variedColor(palette.pavingA, palette.pavingB, rand(), 0.76 + rand() * 0.18).lerp(
      colorB.setHex(palette.trim),
      trimMix
    );
    setInstance(
      slabMesh,
      i,
      x,
      0.035,
      z,
      0,
      rand() * Math.PI * 2,
      0,
      0.82 + rand() * 0.42,
      1,
      0.72 + rand() * 0.36,
      color
    );
  }
  finishInstanced(slabMesh);

  // ---------------------------------------------------------------------------
  // 2. Bordas, escadas e terraços externos em um único InstancedMesh
  // ---------------------------------------------------------------------------
  const stonework: StoneworkTransform[] = [];
  const pushStonework = (
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
    hexA: number,
    hexB: number,
    mixAmount = rand()
  ) => {
    stonework.push({
      x,
      y,
      z,
      rx,
      ry,
      rz,
      sx,
      sy,
      sz,
      color: variedColor(hexA, hexB, mixAmount).clone(),
    });
  };

  const borderPerSide = Math.max(10, Math.floor(budget.stonework / 7));
  const borderSegment = arenaSize / borderPerSide;
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < borderPerSide; i++) {
      const along = -halfArena + (i + 0.5) * borderSegment;
      if (Math.abs(along) < 3.6) continue; // respiro nos portões cardeais
      const edge = halfArena + 0.42;
      const isTrim = i % 5 === 0;
      const length = borderSegment * 0.82;
      if (side === 0) {
        pushStonework(along, 0.13, -edge, 0, 0, 0, length, 0.26, 0.44,
          isTrim ? palette.trim : palette.pavingA, palette.pavingB, isTrim ? 0.18 : rand());
      } else if (side === 1) {
        pushStonework(along, 0.13, edge, 0, 0, 0, length, 0.26, 0.44,
          isTrim ? palette.trim : palette.pavingA, palette.pavingB, isTrim ? 0.18 : rand());
      } else if (side === 2) {
        pushStonework(-edge, 0.13, along, 0, 0, 0, 0.44, 0.26, length,
          isTrim ? palette.trim : palette.pavingA, palette.pavingB, isTrim ? 0.18 : rand());
      } else {
        pushStonework(edge, 0.13, along, 0, 0, 0, 0.44, 0.26, length,
          isTrim ? palette.trim : palette.pavingA, palette.pavingB, isTrim ? 0.18 : rand());
      }
    }
  }

  const cardinalDirs = [
    { x: 0, z: -1 },
    { x: 0, z: 1 },
    { x: -1, z: 0 },
    { x: 1, z: 0 },
  ];
  for (const dir of cardinalDirs) {
    const lateral = { x: -dir.z, z: dir.x };
    for (let step = 0; step < 5; step++) {
      const width = 8.7 - step * 0.38;
      const depth = 0.94;
      const height = 0.18 + step * 0.17;
      const distance = halfArena + 1.02 + step * 0.88;
      pushStonework(
        dir.x * distance,
        height * 0.5,
        dir.z * distance,
        0,
        0,
        0,
        dir.x === 0 ? width : depth,
        height,
        dir.z === 0 ? width : depth,
        palette.pavingA,
        palette.pavingB,
        0.25 + step * 0.14
      );
    }

    // Muretas inclinadas acompanhando a escada, com acabamento do bioma.
    for (const sideSign of [-1, 1] as const) {
      const distance = halfArena + 2.95;
      const offset = sideSign * 4.55;
      const x = dir.x * distance + lateral.x * offset;
      const z = dir.z * distance + lateral.z * offset;
      const slope = 0.16;
      pushStonework(
        x,
        0.72,
        z,
        dir.z === -1 ? slope : dir.z === 1 ? -slope : 0,
        0,
        dir.x === 1 ? slope : dir.x === -1 ? -slope : 0,
        dir.x === 0 ? 0.34 : 5.25,
        0.3,
        dir.z === 0 ? 0.34 : 5.25,
        palette.trim,
        palette.pavingB,
        0.32
      );
    }
  }

  for (const sx of [-1, 1] as const) {
    for (const sz of [-1, 1] as const) {
      pushStonework(
        sx * (halfArena + 1.15),
        0.21,
        sz * (halfArena + 1.15),
        0,
        Math.PI * 0.25,
        0,
        2.5,
        0.42,
        2.5,
        palette.pavingB,
        palette.trim,
        0.28
      );
    }
  }

  const stoneworkGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const stoneworkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      bumpMap: textures.stoneBump,
      bumpScale: 0.06,
      roughness: 0.76,
      metalness: 0.1,
    })
  );
  const stoneworkMesh = new THREE.InstancedMesh(
    stoneworkGeo,
    stoneworkMat,
    Math.max(1, stonework.length)
  );
  stoneworkMesh.name = 'courtyard_borders_stairs_terraces';
  stoneworkMesh.receiveShadow = true;
  stonework.forEach((item, index) => {
    setInstance(
      stoneworkMesh,
      index,
      item.x,
      item.y,
      item.z,
      item.rx,
      item.ry,
      item.rz,
      item.sx,
      item.sy,
      item.sz,
      item.color
    );
  });
  finishInstanced(stoneworkMesh);

  // ---------------------------------------------------------------------------
  // 3. Manchas vivas de grama/musgo/flores por região
  // ---------------------------------------------------------------------------
  // Manchas de musgo/grama: montinhos baixos e arredondados, pequenos e
  // com a cor misturada à pedra — nunca discos planos gigantes no chão.
  const patchGeo = trackGeo(new THREE.SphereGeometry(1, isEco ? 10 : 14, 6));
  patchGeo.scale(1, 0.14, 1);
  const patchMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const patchMesh = new THREE.InstancedMesh(patchGeo, patchMat, budget.groundPatches);
  patchMesh.name = 'courtyard_vivid_ground_patches';
  patchMesh.receiveShadow = true;
  for (let i = 0; i < budget.groundPatches; i++) {
    const near = i % 20 < 14 ? pointNearObstacle(0.35, 2.2) : null;
    const point = keepOutsideCenter(near ?? randomArenaPoint(1.8), 8.1);
    const base = i % 9 === 0
      ? variedColor(palette.patchB, palette.accent, 0.25 + rand() * 0.3, 0.62 + rand() * 0.16)
      : variedColor(palette.patchA, palette.patchB, rand() * 0.55, 0.66 + rand() * 0.18);
    const color = base.lerp(colorB.setHex(palette.pavingA), 0.42);
    setInstance(
      patchMesh,
      i,
      point.x,
      0.01,
      point.z,
      0,
      rand() * Math.PI * 2,
      0,
      0.5 + rand() * 0.62,
      0.7 + rand() * 0.6,
      0.42 + rand() * 0.5,
      color
    );
  }
  finishInstanced(patchMesh);

  // ---------------------------------------------------------------------------
  // 4. Cogumelos coloridos em cachos (tronco + chapéu, 2 draw calls)
  // ---------------------------------------------------------------------------
  // Cogumelo pequeno de verdade: caule alto e visível, chapéu arredondado
  // menor que o herói e brilho discreto (antes virava disco roxo gigante).
  const mushroomStemGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.18, 0.8, 8));
  mushroomStemGeo.translate(0, 0.4, 0);
  const mushroomCapGeo = trackGeo(
    new THREE.SphereGeometry(0.34, isEco ? 10 : 13, 7, 0, Math.PI * 2, 0, Math.PI * 0.58)
  );
  mushroomCapGeo.scale(1, 0.8, 1);
  mushroomCapGeo.translate(0, 0.76, 0);
  const mushroomStemMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const mushroomCapMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: palette.mushroom,
      emissiveIntensity: isEco ? 0.07 : quality === 'balanced' ? 0.12 : 0.18,
    })
  );
  const mushroomStemMesh = new THREE.InstancedMesh(
    mushroomStemGeo,
    mushroomStemMat,
    budget.mushrooms
  );
  const mushroomCapMesh = new THREE.InstancedMesh(
    mushroomCapGeo,
    mushroomCapMat,
    budget.mushrooms
  );
  mushroomStemMesh.name = 'courtyard_mushroom_stems';
  mushroomCapMesh.name = 'courtyard_mushroom_caps';

  // Cachos encostados em obstáculos ou na faixa da borda, longe do centro
  // e dos caminhos — enfeite de canto, como nas referências.
  const edgeAnchor = (): { x: number; z: number } => {
    const side = Math.floor(rand() * 4);
    const along = (rand() * 2 - 1) * Math.max(6, halfArena - 3.2);
    const inset = halfArena - 1.6 - rand() * 3.4;
    if (side === 0) return { x: along, z: -inset };
    if (side === 1) return { x: along, z: inset };
    if (side === 2) return { x: -inset, z: along };
    return { x: inset, z: along };
  };
  let mushroomAnchor = pointNearObstacle(0.5, 1.9) ?? edgeAnchor();
  for (let i = 0; i < budget.mushrooms; i++) {
    if (i % 3 === 0) {
      mushroomAnchor = pointNearObstacle(0.45, 1.9) ?? edgeAnchor();
    }
    const angle = rand() * Math.PI * 2;
    const dist = rand() * 0.5;
    const x = clampToArena(mushroomAnchor.x + Math.cos(angle) * dist, 1);
    const z = clampToArena(mushroomAnchor.z + Math.sin(angle) * dist, 1);
    const scale = 0.55 + rand() * 0.45;
    const scaleY = scale * (0.9 + rand() * 0.35);
    const rotation = rand() * Math.PI * 2;
    setInstance(
      mushroomStemMesh,
      i,
      x,
      0,
      z,
      0,
      rotation,
      0,
      scale,
      scaleY,
      scale,
      variedColor(0xd8cfc0, palette.pavingB, rand() * 0.35)
    );
    const capHex = i % 5 === 0 ? palette.secondary : i % 3 === 0 ? palette.accent : palette.mushroom;
    const capColor = variedColor(capHex, palette.mushroom, rand() * 0.45, 0.78 + rand() * 0.16)
      .lerp(colorB.setHex(palette.pavingB), 0.3);
    setInstance(
      mushroomCapMesh,
      i,
      x,
      0,
      z,
      0,
      rotation,
      0,
      scale,
      scaleY,
      scale,
      capColor
    );
  }
  finishInstanced(mushroomStemMesh);
  finishInstanced(mushroomCapMesh);

  // ---------------------------------------------------------------------------
  // 5. Urnas e colunas caídas perto de portões/obstáculos
  // ---------------------------------------------------------------------------
  const urnProfile = [
    new THREE.Vector2(0.02, 0),
    new THREE.Vector2(0.3, 0.02),
    new THREE.Vector2(0.38, 0.16),
    new THREE.Vector2(0.3, 0.42),
    new THREE.Vector2(0.22, 0.66),
    new THREE.Vector2(0.34, 0.86),
    new THREE.Vector2(0.42, 1.0),
    new THREE.Vector2(0.34, 1.06),
  ];
  const urnGeo = trackGeo(new THREE.LatheGeometry(urnProfile, isEco ? 8 : 10));
  const urnMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const urnMesh = new THREE.InstancedMesh(urnGeo, urnMat, budget.urns);
  urnMesh.name = 'courtyard_urns';
  urnMesh.castShadow = castShadows && !isEco;
  urnMesh.receiveShadow = true;

  for (let i = 0; i < budget.urns; i++) {
    let x = 0;
    let z = 0;
    if (i < 8) {
      const dir = cardinalDirs[Math.floor(i / 2)];
      const lateral = { x: -dir.z, z: dir.x };
      const offset = i % 2 === 0 ? -3.65 : 3.65;
      const distance = halfArena + 0.95;
      x = dir.x * distance + lateral.x * offset;
      z = dir.z * distance + lateral.z * offset;
    } else {
      const point = pointNearObstacle(0.55, 1.65) ?? randomArenaPoint(2.2);
      x = point.x;
      z = point.z;
    }
    const scale = 0.82 + rand() * 0.48;
    setInstance(
      urnMesh,
      i,
      x,
      0,
      z,
      0,
      rand() * Math.PI * 2,
      0,
      scale,
      scale * (0.9 + rand() * 0.28),
      scale,
      variedColor(palette.urn, i % 4 === 0 ? palette.trim : palette.pavingB, rand() * 0.55)
    );
  }
  finishInstanced(urnMesh);

  const fallenColumnGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.34, 2.35, isEco ? 8 : 10));
  fallenColumnGeo.rotateZ(Math.PI / 2);
  const fallenColumnMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const fallenColumnMesh = new THREE.InstancedMesh(
    fallenColumnGeo,
    fallenColumnMat,
    budget.fallenColumns
  );
  fallenColumnMesh.name = 'courtyard_fallen_columns';
  fallenColumnMesh.castShadow = castShadows && !isEco;
  fallenColumnMesh.receiveShadow = true;
  for (let i = 0; i < budget.fallenColumns; i++) {
    const near = pointNearObstacle(0.75, 2.1);
    const point = near ?? {
      x: clampToArena((rand() * 2 - 1) * halfArena, 2),
      z: (rand() > 0.5 ? 1 : -1) * (halfArena - 1.7 - rand() * 2.4),
    };
    const scale = 0.78 + rand() * 0.55;
    setInstance(
      fallenColumnMesh,
      i,
      point.x,
      0.31 * scale,
      point.z,
      0,
      rand() * Math.PI * 2,
      (rand() - 0.5) * 0.08,
      scale,
      scale,
      scale,
      variedColor(palette.pavingA, palette.pavingB)
    );
  }
  finishInstanced(fallenColumnMesh);

  // ---------------------------------------------------------------------------
  // 6. Estandartes externos com as cores do bioma
  // ---------------------------------------------------------------------------
  const bannerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 3.15, 7));
  bannerPoleGeo.translate(0, 1.58, 0);
  const bannerClothGeo = trackGeo(new THREE.PlaneGeometry(0.84, 1.38));
  bannerClothGeo.translate(0.45, 2.28, 0);
  const bannerPoleMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const bannerClothMat = trackMat(
    new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: palette.accent,
      emissiveIntensity: isEco ? 0.12 : 0.2,
      side: THREE.DoubleSide,
    })
  );
  const bannerPoleMesh = new THREE.InstancedMesh(bannerPoleGeo, bannerPoleMat, budget.banners);
  const bannerClothMesh = new THREE.InstancedMesh(bannerClothGeo, bannerClothMat, budget.banners);
  bannerPoleMesh.name = 'courtyard_banner_poles';
  bannerClothMesh.name = 'courtyard_banner_cloths';
  bannerPoleMesh.castShadow = castShadows && !isEco;

  for (let i = 0; i < budget.banners; i++) {
    let x = 0;
    let z = 0;
    let rotationY = 0;
    if (i < 8) {
      const dir = cardinalDirs[Math.floor(i / 2)];
      const lateral = { x: -dir.z, z: dir.x };
      const offset = i % 2 === 0 ? -4.75 : 4.75;
      const distance = halfArena + 1.25;
      x = dir.x * distance + lateral.x * offset;
      z = dir.z * distance + lateral.z * offset;
      rotationY = Math.atan2(-dir.x, -dir.z) + (rand() - 0.5) * 0.16;
    } else {
      const angle = ((i - 8) / Math.max(1, budget.banners - 8)) * Math.PI * 2 + 0.4;
      const distance = halfArena + 1.35 + rand() * 1.2;
      x = Math.cos(angle) * distance;
      z = Math.sin(angle) * distance;
      rotationY = Math.atan2(-x, -z) + (rand() - 0.5) * 0.2;
    }
    const scale = 0.9 + rand() * 0.28;
    setInstance(
      bannerPoleMesh,
      i,
      x,
      0,
      z,
      0,
      rotationY,
      0,
      scale,
      scale,
      scale,
      variedColor(0x2b2118, palette.trim, 0.18 + rand() * 0.3)
    );
    setInstance(
      bannerClothMesh,
      i,
      x,
      0,
      z,
      0,
      rotationY,
      0,
      scale,
      scale,
      scale,
      variedColor(i % 3 === 0 ? palette.secondary : palette.accent, palette.trim, rand() * 0.28)
    );
  }
  finishInstanced(bannerPoleMesh);
  finishInstanced(bannerClothMesh);

  const instanceCount =
    budget.pavingSlabs +
    stonework.length +
    budget.groundPatches +
    budget.mushrooms * 2 +
    budget.urns +
    budget.fallenColumns +
    budget.banners * 2;

  return {
    group,
    budget,
    palette,
    instanceCount,
    drawCalls: budget.drawCalls,
    dispose: () => {
      geos.forEach((geo) => geo.dispose());
      mats.forEach((mat) => mat.dispose());
    },
  };
}
