import * as THREE from 'three';

/**
 * Barracas de mercado de verdade (toldo listrado inclinado, balcão,
 * caixas, barris, mercadorias coloridas, lampião e bandeira), desenhadas
 * para leitura de cima, no estilo vivo das referências do dono.
 *
 * Todas as peças de todas as barracas são instanciadas por tipo de forma:
 * 7 draw calls no total, independente do número de barracas. Sem luzes
 * novas (o lampião é só emissivo). No preset eco entram menos mercadorias.
 */
export interface MarketStallPlacement {
  x: number;
  z: number;
  rotationY: number;
  variant: number;
}

export interface MarketBuntingSpan {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  heightY?: number;
}

export interface MarketStallBuildOptions {
  eco: boolean;
  castShadows: boolean;
  regGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  regMat: <T extends THREE.Material>(m: T) => T;
  bunting?: MarketBuntingSpan[];
}

export const MARKET_STALL_DRAW_CALLS = 7;

/** Cor principal do toldo/tapete por variante (identidade DARKORIA). */
const VARIANT_COLORS = [0xb91c1c, 0x7c3aed, 0x0f766e, 0xd97706, 0x1d4ed8, 0xbe185d];
const CREAM = 0xf5e6c8;
const WOOD_DARK = 0x4a2f1d;
const WOOD = 0x6b4429;
const WOOD_LIGHT = 0x9a6b42;
const GOODS_COLORS = [0xef4444, 0xf59e0b, 0x84cc16, 0xec4899, 0x38bdf8, 0xa855f7, 0xfacc15];

type PartKey = 'box' | 'cylinder' | 'sphere' | 'torus' | 'cone' | 'gem' | 'lanternCore';

interface PartInstance {
  matrix: THREE.Matrix4;
  color: number;
}

export function buildMarketStalls3D(
  placements: MarketStallPlacement[],
  opts: MarketStallBuildOptions
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'market_stalls';
  const parts: Record<PartKey, PartInstance[]> = {
    box: [],
    cylinder: [],
    sphere: [],
    torus: [],
    cone: [],
    gem: [],
    lanternCore: [],
  };

  const dummy = new THREE.Object3D();
  const stallMatrix = new THREE.Matrix4();
  const localMatrix = new THREE.Matrix4();

  const addPart = (
    key: PartKey,
    color: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, ry, rz);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    localMatrix.copy(stallMatrix).multiply(dummy.matrix);
    parts[key].push({ matrix: localMatrix.clone(), color });
  };

  for (const placement of placements) {
    dummy.position.set(placement.x, 0, placement.z);
    dummy.rotation.set(0, placement.rotationY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    stallMatrix.copy(dummy.matrix);

    const main = VARIANT_COLORS[Math.abs(placement.variant) % VARIANT_COLORS.length];
    const goodsOffset = Math.abs(placement.variant) % GOODS_COLORS.length;

    // Tapete sob a barraca (borda na cor da barraca, centro claro)
    addPart('box', main, 0, 0.025, 0.15, 4.7, 0.05, 3.3);
    addPart('box', CREAM, 0, 0.045, 0.15, 4.15, 0.05, 2.8);

    // Postes: frente mais baixa, fundo mais alto (toldo inclinado)
    for (const px of [-1.7, 1.7]) {
      addPart('cylinder', WOOD_DARK, px, 1.15, 1.0, 0.1, 2.3, 0.1);
      addPart('cylinder', WOOD_DARK, px, 1.55, -1.0, 0.1, 3.1, 0.1);
    }
    // Travessa frontal sob o toldo
    addPart('box', WOOD, 0, 2.28, 1.0, 3.55, 0.12, 0.12);

    // Balcão com tampo de tábuas e placa pendurada
    addPart('box', WOOD, 0, 0.5, 0.72, 3.4, 1.0, 0.92);
    addPart('box', WOOD_LIGHT, 0, 1.05, 0.72, 3.62, 0.12, 1.14);
    addPart('box', CREAM, 0, 0.72, 1.22, 1.35, 0.48, 0.06);
    addPart('box', main, 0, 0.72, 1.26, 1.12, 0.3, 0.04);

    // Prateleira do fundo
    addPart('box', WOOD, 0, 1.52, -0.78, 3.3, 0.1, 0.62);
    addPart('box', WOOD_DARK, 0, 0.55, -0.86, 3.3, 1.1, 0.16);

    // Toldo listrado inclinado + babado frontal
    const slope = 0.4;
    for (let s = 0; s < 7; s++) {
      const sx = -1.65 + s * 0.55;
      const stripeColor = s % 2 === 0 ? main : CREAM;
      addPart('box', stripeColor, sx, 2.78, 0.08, 0.57, 0.09, 2.75, slope);
      addPart('sphere', stripeColor, sx, 2.24, 1.34, 0.29, 0.19, 0.13);
    }

    // Caixas empilhadas de um lado, barris do outro
    addPart('box', WOOD_LIGHT, -2.12, 0.42, 0.62, 0.88, 0.84, 0.88, 0, 0.18);
    addPart('box', WOOD, -2.05, 1.16, 0.58, 0.66, 0.64, 0.66, 0, -0.22);
    if (!opts.eco) addPart('box', WOOD_LIGHT, -2.2, 0.34, -0.42, 0.7, 0.68, 0.7, 0, 0.4);
    for (const [bx, bz] of [
      [2.12, 0.66],
      [2.2, -0.28],
    ] as const) {
      addPart('cylinder', WOOD, bx, 0.5, bz, 0.44, 1.0, 0.44);
      addPart('torus', 0x2b2f3a, bx, 0.78, bz, 0.45, 0.45, 0.45, Math.PI / 2);
      addPart('torus', 0x2b2f3a, bx, 0.24, bz, 0.45, 0.45, 0.45, Math.PI / 2);
    }

    // Mercadorias coloridas no balcão (frutas/poções) e na prateleira
    const goodsCount = opts.eco ? 6 : 11;
    for (let g = 0; g < goodsCount; g++) {
      const gx = -1.45 + (g % 6) * 0.58;
      const gz = g < 6 ? 0.55 : 0.95;
      const color = GOODS_COLORS[(g + goodsOffset) % GOODS_COLORS.length];
      addPart('sphere', color, gx, 1.28, gz, 0.17, 0.16, 0.17);
    }
    const bottleCount = opts.eco ? 3 : 6;
    for (let b = 0; b < bottleCount; b++) {
      const bx = -1.35 + b * 0.54;
      const color = GOODS_COLORS[(b * 2 + goodsOffset + 1) % GOODS_COLORS.length];
      addPart('cylinder', color, bx, 1.8, -0.78, 0.1, 0.46, 0.1);
      addPart('cylinder', WOOD_DARK, bx, 2.08, -0.78, 0.055, 0.12, 0.055);
    }
    if (!opts.eco) {
      for (let gem = 0; gem < 3; gem++) {
        addPart(
          'gem',
          GOODS_COLORS[(gem * 3 + goodsOffset) % GOODS_COLORS.length],
          -0.7 + gem * 0.7,
          1.3,
          0.28,
          0.19,
          0.26,
          0.19,
          0,
          gem * 0.7
        );
      }
    }

    // Lampião pendurado no poste frontal (só emissivo, sem luz nova)
    addPart('box', WOOD_DARK, 1.7, 2.24, 1.22, 0.08, 0.08, 0.5);
    addPart('cone', 0x2b2f3a, 1.7, 2.14, 1.42, 0.24, 0.2, 0.24);
    addPart('lanternCore', 0xffc266, 1.7, 1.92, 1.42, 0.15, 0.19, 0.15);
    addPart('cylinder', 0x2b2f3a, 1.7, 1.76, 1.42, 0.16, 0.05, 0.16);

    // Bandeira no poste do fundo
    addPart('cylinder', WOOD_DARK, -1.7, 3.75, -1.0, 0.045, 1.35, 0.045);
    addPart('box', main, -1.32, 4.18, -1.0, 0.78, 0.44, 0.045);
    addPart('sphere', 0xf59e0b, -1.7, 4.48, -1.0, 0.09, 0.09, 0.09);
  }

  // Bandeirinhas penduradas atravessando o corredor do mercado
  for (const span of opts.bunting ?? []) {
    const heightY = span.heightY ?? 3.6;
    const steps = opts.eco ? 7 : 11;
    stallMatrix.identity();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const sag = Math.sin(t * Math.PI) * 0.55;
      addPart(
        'cone',
        VARIANT_COLORS[i % VARIANT_COLORS.length],
        span.x1 + (span.x2 - span.x1) * t,
        heightY - sag,
        span.z1 + (span.z2 - span.z1) * t,
        0.24,
        0.38,
        0.05,
        Math.PI
      );
    }
  }

  const geometries: Record<PartKey, THREE.BufferGeometry> = {
    box: opts.regGeo(new THREE.BoxGeometry(1, 1, 1)),
    cylinder: opts.regGeo(new THREE.CylinderGeometry(1, 1, 1, 10)),
    sphere: opts.regGeo(new THREE.SphereGeometry(1, 12, 9)),
    torus: opts.regGeo(new THREE.TorusGeometry(1, 0.09, 6, 14)),
    cone: opts.regGeo(new THREE.ConeGeometry(1, 1, 10)),
    gem: opts.regGeo(new THREE.OctahedronGeometry(1, 0)),
    lanternCore: opts.regGeo(new THREE.SphereGeometry(1, 10, 8)),
  };
  const materials: Record<PartKey, THREE.Material> = {
    box: opts.regMat(new THREE.MeshStandardMaterial({ roughness: 0.84, metalness: 0.04 })),
    cylinder: opts.regMat(new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0.05 })),
    sphere: opts.regMat(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.06 })),
    torus: opts.regMat(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.65 })),
    cone: opts.regMat(new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 })),
    gem: opts.regMat(new THREE.MeshStandardMaterial({ roughness: 0.22, metalness: 0.35 })),
    lanternCore: opts.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffc266,
        emissive: 0xff9d2e,
        emissiveIntensity: 1.9,
        roughness: 0.3,
      })
    ),
  };

  const color = new THREE.Color();
  (Object.keys(parts) as PartKey[]).forEach((key) => {
    const list = parts[key];
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometries[key], materials[key], list.length);
    mesh.name = `market_stall_${key}`;
    list.forEach((part, index) => {
      mesh.setMatrixAt(index, part.matrix);
      mesh.setColorAt(index, color.setHex(part.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = opts.castShadows && key !== 'sphere' && key !== 'lanternCore';
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  return group;
}
