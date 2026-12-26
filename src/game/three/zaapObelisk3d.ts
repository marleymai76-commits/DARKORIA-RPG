import * as THREE from 'three';

/**
 * Obelisco Zaap modernizado: pedra alta e pontuda sobre base em degraus,
 * runas brilhantes nas faces, cristal flutuando no topo, anel de energia
 * girando ao redor e feixe de luz para o céu — portal mágico com cara de
 * obelisco, identidade DARKORIA. Substitui o arco/anel com disco brilhante
 * e o totem cônico que o dono fotografou na Capital Ancestral.
 *
 * Um obelisco por mapa, sem luzes novas (brilho é só emissivo/aditivo).
 * No preset eco: sem feixe, sem segundo anel, sem cristais de canto e
 * runas só na frente e atrás.
 */
export interface ZaapObeliskBuildOptions {
  /** Cor da energia do portal (azul em zona segura, roxo fora dela). */
  color: THREE.Color;
  eco: boolean;
  castShadows: boolean;
  regGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  regMat: <T extends THREE.Material>(m: T) => T;
}

export interface ZaapObeliskBuild {
  group: THREE.Group;
  /** Anel de energia que gira ao redor do fuste (animado pelo chamador). */
  spinRing: THREE.Group;
  /** Cristal flutuante acima da ponta (animado pelo chamador). */
  crystal: THREE.Mesh;
  crystalBaseY: number;
  glowMat: THREE.MeshStandardMaterial;
}

/** Altura total aproximada até o cristal, para posicionar o rótulo. */
export const ZAAP_OBELISK_LABEL_Y = 8.8;

const STONE_DARK = 0x2b2f3d;
const STONE = 0x3a4054;
const STONE_LIGHT = 0x4b5269;
const GOLD = 0xc9973f;

export function buildZaapObelisk3D(opts: ZaapObeliskBuildOptions): ZaapObeliskBuild {
  const { color, eco, castShadows, regGeo, regMat } = opts;
  const group = new THREE.Group();
  group.name = 'zaap_obelisk';

  const stoneMat = regMat(
    new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.78, metalness: 0.18, flatShading: true })
  );
  const stoneDarkMat = regMat(
    new THREE.MeshStandardMaterial({ color: STONE_DARK, roughness: 0.85, metalness: 0.12, flatShading: true })
  );
  const stoneLightMat = regMat(
    new THREE.MeshStandardMaterial({ color: STONE_LIGHT, roughness: 0.7, metalness: 0.2, flatShading: true })
  );
  const goldMat = regMat(
    new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.32, metalness: 0.85 })
  );
  const glowMat = regMat(
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.7,
      roughness: 0.2,
      metalness: 0.2,
    })
  );

  const addBox = (
    name: string,
    w: number,
    h: number,
    d: number,
    y: number,
    mat: THREE.Material
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.name = name;
    mesh.position.y = y;
    mesh.castShadow = castShadows;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Base em degraus quadrados, com filete dourado no degrau do meio.
  addBox('zaap_step_1', 4.8, 0.34, 4.8, 0.17, stoneDarkMat);
  addBox('zaap_step_2', 3.8, 0.32, 3.8, 0.5, stoneMat);
  addBox('zaap_step_trim', 3.9, 0.09, 3.9, 0.68, goldMat);
  addBox('zaap_step_3', 2.8, 0.34, 2.8, 0.86, stoneLightMat);

  // Fuste alto e afunilado de 4 faces (obelisco clássico), faces alinhadas
  // aos eixos do mapa para as runas ficarem de frente para quem chega.
  const shaftBaseY = 1.03;
  const shaftHeight = 5.4;
  const shaft = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(0.58, 1.0, shaftHeight, 4, 1)),
    stoneMat
  );
  shaft.name = 'zaap_shaft';
  shaft.rotation.y = Math.PI / 4;
  shaft.position.y = shaftBaseY + shaftHeight / 2;
  shaft.castShadow = castShadows;
  shaft.receiveShadow = true;
  group.add(shaft);

  // Colarinho dourado na base do fuste.
  const collar = new THREE.Mesh(
    regGeo(new THREE.CylinderGeometry(1.12, 1.28, 0.42, 4, 1)),
    goldMat
  );
  collar.name = 'zaap_collar';
  collar.rotation.y = Math.PI / 4;
  collar.position.y = shaftBaseY + 0.21;
  collar.castShadow = castShadows;
  group.add(collar);

  // Ponta piramidal dourada (pyramidion).
  const pyramidion = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.82, 1.15, 4)), goldMat);
  pyramidion.name = 'zaap_pyramidion';
  pyramidion.rotation.y = Math.PI / 4;
  pyramidion.position.y = shaftBaseY + shaftHeight + 0.575;
  pyramidion.castShadow = castShadows;
  group.add(pyramidion);

  // Runas brilhantes descendo pelas faces, instanciadas (1 draw call).
  const runeFaces = eco ? [0, Math.PI] : [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
  const runesPerFace = eco ? 3 : 5;
  const runeGeo = regGeo(new THREE.BoxGeometry(0.36, 0.52, 0.07));
  const runes = new THREE.InstancedMesh(runeGeo, glowMat, runeFaces.length * runesPerFace);
  runes.name = 'zaap_runes';
  const dummy = new THREE.Object3D();
  let runeIndex = 0;
  for (const faceAngle of runeFaces) {
    for (let i = 0; i < runesPerFace; i++) {
      const t = runesPerFace === 1 ? 0.5 : i / (runesPerFace - 1);
      const y = shaftBaseY + 0.85 + t * (shaftHeight - 1.7);
      // Apótema da face naquela altura (fuste afunila) + respiro.
      const radiusAtY = 1.0 + (0.58 - 1.0) * ((y - shaftBaseY) / shaftHeight);
      const offset = radiusAtY * Math.SQRT1_2 + 0.045;
      dummy.position.set(Math.sin(faceAngle) * offset, y, Math.cos(faceAngle) * offset);
      dummy.rotation.set(0, faceAngle, i % 2 === 0 ? 0 : Math.PI / 4);
      const glyphScale = i % 3 === 1 ? 0.62 : 1;
      dummy.scale.set(glyphScale, 1, 1);
      dummy.updateMatrix();
      runes.setMatrixAt(runeIndex++, dummy.matrix);
    }
  }
  runes.instanceMatrix.needsUpdate = true;
  group.add(runes);

  // Anel rúnico no chão ao redor da base.
  const floorRing = new THREE.Mesh(regGeo(new THREE.RingGeometry(2.75, 3.15, 36)), glowMat);
  floorRing.name = 'zaap_floor_ring';
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.06;
  group.add(floorRing);

  // Anel de energia girando ao redor do fuste, com cristais marcando o giro.
  const spinRing = new THREE.Group();
  spinRing.name = 'zaap_spin_ring';
  spinRing.position.y = shaftBaseY + 2.9;
  const ringMesh = new THREE.Mesh(regGeo(new THREE.TorusGeometry(1.75, 0.07, 8, 40)), glowMat);
  ringMesh.rotation.x = Math.PI / 2;
  spinRing.add(ringMesh);
  const ringGemGeo = regGeo(new THREE.OctahedronGeometry(0.24, 0));
  for (let i = 0; i < 4; i++) {
    const a = (Math.PI * 2 * i) / 4;
    const gem = new THREE.Mesh(ringGemGeo, glowMat);
    gem.position.set(Math.cos(a) * 1.75, 0, Math.sin(a) * 1.75);
    gem.scale.y = 1.6;
    spinRing.add(gem);
  }
  group.add(spinRing);

  if (!eco) {
    // Segundo anel inclinado, girando junto, e cristais nos cantos da base.
    const tiltRing = new THREE.Mesh(regGeo(new THREE.TorusGeometry(2.15, 0.045, 6, 40)), glowMat);
    tiltRing.name = 'zaap_tilt_ring';
    tiltRing.rotation.x = Math.PI / 2.6;
    spinRing.add(tiltRing);

    const cornerPedestalGeo = regGeo(new THREE.BoxGeometry(0.42, 0.72, 0.42));
    const cornerGemGeo = regGeo(new THREE.OctahedronGeometry(0.3, 0));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pedestal = new THREE.Mesh(cornerPedestalGeo, stoneDarkMat);
        pedestal.position.set(sx * 1.95, 0.7, sz * 1.95);
        pedestal.castShadow = castShadows;
        group.add(pedestal);
        const gem = new THREE.Mesh(cornerGemGeo, glowMat);
        gem.name = 'zaap_corner_crystal';
        gem.position.set(sx * 1.95, 1.35, sz * 1.95);
        gem.scale.y = 1.7;
        group.add(gem);
      }
    }
  }

  // Cristal flutuando acima da ponta.
  const crystalBaseY = shaftBaseY + shaftHeight + 1.75;
  const crystal = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.46, 0)), glowMat);
  crystal.name = 'zaap_crystal';
  crystal.position.y = crystalBaseY;
  crystal.scale.y = 1.8;
  group.add(crystal);

  if (!eco) {
    // Feixe de luz do cristal para o céu, para enxergar o portal de longe.
    const beam = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.32, 0.85, 7.5, 12, 1, true)),
      regMat(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      )
    );
    beam.name = 'zaap_beam';
    beam.position.y = crystalBaseY + 3.6;
    group.add(beam);
  }

  return { group, spinRing, crystal, crystalBaseY, glowMat };
}
