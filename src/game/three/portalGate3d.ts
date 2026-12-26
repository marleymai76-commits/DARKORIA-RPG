import * as THREE from 'three';

/**
 * Portal de travessia entre regiões/cidades modernizado: arco de pedra com
 * runas brilhantes, vórtice de energia girando no meio na cor do destino,
 * partículas subindo e anel rúnico no chão. Substitui o círculo escuro com
 * seta e peças soltas que o dono fotografou no portal da Bastilha — de cima
 * o arco, o anel e as partículas continuam legíveis como portal mágico.
 *
 * Sem luzes novas (brilho é só emissivo/aditivo). No preset eco: menos
 * partículas, runas só na frente e sem o segundo disco do vórtice.
 */
export interface PortalGateBuildOptions {
  /** Cor da energia do portal: cor do bioma de destino (vermelho se selado). */
  color: THREE.Color;
  eco: boolean;
  castShadows: boolean;
  regGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  regMat: <T extends THREE.Material>(m: T) => T;
  regTex: <T extends THREE.Texture>(t: T) => T;
}

export interface PortalGateBuild {
  group: THREE.Group;
  /** Discos do vórtice (girar em z, sentidos opostos). */
  vortex: THREE.Mesh;
  vortexInner: THREE.Mesh | null;
  /** Grupos que giram em y: anel rúnico do chão e partículas. */
  spinGroups: THREE.Group[];
  /** Cristais flutuantes no topo dos pilares. */
  crystals: Array<{ mesh: THREE.Mesh; baseY: number }>;
  glowMat: THREE.MeshStandardMaterial;
  particleCount: number;
}

/** Altura para posicionar o nome do destino acima do arco. */
export const PORTAL_GATE_LABEL_Y = 6.6;

const STONE_DARK = 0x4a4a52;
const STONE = 0x6e6a63;
const STONE_LIGHT = 0x8d877c;
const GOLD = 0xc9973f;

function createVortexTexture(color: THREE.Color): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rgb = `${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)}`;
    ctx.clearRect(0, 0, 256, 256);
    ctx.translate(128, 128);
    // Fundo translúcido do vórtice, mais forte no centro.
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, 126);
    grad.addColorStop(0, `rgba(${rgb},0.85)`);
    grad.addColorStop(0.55, `rgba(${rgb},0.42)`);
    grad.addColorStop(1, `rgba(${rgb},0.05)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 126, 0, Math.PI * 2);
    ctx.fill();
    // Braços em espiral: é o desenho que mostra o giro do vórtice.
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const angle = arm * ((Math.PI * 2) / 3) + t * Math.PI * 1.7;
        const radius = 12 + t * 104;
        const x = Math.cos(angle) * radius;
        const y = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Núcleo branco.
    const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 34);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function buildPortalGate3D(opts: PortalGateBuildOptions): PortalGateBuild {
  const { color, eco, castShadows, regGeo, regMat, regTex } = opts;
  const group = new THREE.Group();
  group.name = 'portal_gate';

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
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.2,
    })
  );

  // Plataforma em degraus de pedra clara (nada de disco escuro no chão),
  // com filete dourado e caminho de entrada/saída ao longo do eixo z.
  const addStep = (name: string, w: number, h: number, d: number, y: number, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, h, d)), mat);
    mesh.name = name;
    mesh.position.y = y;
    mesh.castShadow = castShadows;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  addStep('portal_step_1', 7.6, 0.3, 5.4, 0.15, stoneDarkMat);
  addStep('portal_step_2', 6.6, 0.3, 4.6, 0.45, stoneMat);
  addStep('portal_step_trim', 6.7, 0.09, 4.7, 0.64, goldMat);
  addStep('portal_step_3', 5.6, 0.28, 3.8, 0.82, stoneLightMat);

  // Anel rúnico no chão girando devagar, legível visto de cima.
  const floorRunes = new THREE.Group();
  floorRunes.name = 'portal_floor_runes';
  const floorRing = new THREE.Mesh(regGeo(new THREE.RingGeometry(2.15, 2.5, 36)), glowMat);
  floorRing.name = 'portal_floor_ring';
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = 0.99;
  floorRunes.add(floorRing);
  const tickGeo = regGeo(new THREE.BoxGeometry(0.16, 0.06, 0.42));
  const tickCount = eco ? 8 : 14;
  for (let i = 0; i < tickCount; i++) {
    const a = (Math.PI * 2 * i) / tickCount;
    const tick = new THREE.Mesh(tickGeo, glowMat);
    tick.position.set(Math.cos(a) * 2.85, 0.99, Math.sin(a) * 2.85);
    tick.rotation.y = -a;
    floorRunes.add(tick);
  }
  group.add(floorRunes);

  // Pilares de pedra dos dois lados, com cristal flutuante no topo.
  const crystals: Array<{ mesh: THREE.Mesh; baseY: number }> = [];
  const pillarBaseGeo = regGeo(new THREE.BoxGeometry(1.15, 0.7, 1.15));
  const pillarShaftGeo = regGeo(new THREE.CylinderGeometry(0.42, 0.58, 3.1, 6));
  const pillarCapitalGeo = regGeo(new THREE.BoxGeometry(1.05, 0.42, 1.05));
  const collarGeo = regGeo(new THREE.TorusGeometry(0.52, 0.09, 6, 14));
  const crystalGeo = regGeo(new THREE.OctahedronGeometry(0.34, 0));
  const pillarRuneGeo = regGeo(new THREE.BoxGeometry(0.2, 0.34, 0.07));

  for (const side of [-1, 1] as const) {
    const px = side * 2.55;
    const base = new THREE.Mesh(pillarBaseGeo, stoneDarkMat);
    base.name = 'portal_pillar_base';
    base.position.set(px, 1.3, 0);
    base.castShadow = castShadows;
    base.receiveShadow = true;
    group.add(base);

    const shaft = new THREE.Mesh(pillarShaftGeo, stoneMat);
    shaft.name = 'portal_pillar';
    shaft.position.set(px, 3.2, 0);
    shaft.castShadow = castShadows;
    group.add(shaft);

    const collar = new THREE.Mesh(collarGeo, goldMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(px, 4.55, 0);
    group.add(collar);

    const capital = new THREE.Mesh(pillarCapitalGeo, stoneLightMat);
    capital.name = 'portal_pillar_capital';
    capital.position.set(px, 4.95, 0);
    capital.castShadow = castShadows;
    group.add(capital);

    // Runas descendo pela frente do pilar.
    for (let i = 0; i < 3; i++) {
      const rune = new THREE.Mesh(pillarRuneGeo, glowMat);
      rune.name = 'portal_pillar_rune';
      rune.position.set(px, 2.2 + i * 0.85, 0.52);
      rune.rotation.z = i % 2 === 0 ? 0 : Math.PI / 4;
      group.add(rune);
    }

    const crystal = new THREE.Mesh(crystalGeo, glowMat);
    crystal.name = 'portal_pillar_crystal';
    crystal.position.set(px, 5.65, 0);
    crystal.scale.y = 1.8;
    group.add(crystal);
    crystals.push({ mesh: crystal, baseY: 5.65 });
  }

  // Arco de pedra ligando os pilares, com filete dourado e pedra-chave.
  const archCenterY = 4.9;
  const archRadius = 2.55;
  const archScaleY = 0.62;
  const arch = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(archRadius, 0.36, 8, 26, Math.PI)),
    stoneMat
  );
  arch.name = 'portal_arch';
  arch.position.y = archCenterY;
  arch.scale.y = archScaleY;
  arch.castShadow = castShadows;
  group.add(arch);

  const archTrim = new THREE.Mesh(
    regGeo(new THREE.TorusGeometry(archRadius, 0.1, 6, 26, Math.PI)),
    goldMat
  );
  archTrim.name = 'portal_arch_trim';
  archTrim.position.set(0, archCenterY, 0.34);
  archTrim.scale.y = archScaleY;
  group.add(archTrim);

  const keystone = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.62, 0.95, 0.8)), stoneLightMat);
  keystone.name = 'portal_keystone';
  keystone.position.y = archCenterY + archRadius * archScaleY;
  keystone.castShadow = castShadows;
  group.add(keystone);

  const keystoneGem = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.26, 0)), glowMat);
  keystoneGem.name = 'portal_keystone_gem';
  keystoneGem.position.set(0, keystone.position.y, 0.48);
  keystoneGem.scale.y = 1.7;
  group.add(keystoneGem);
  crystals.push({ mesh: keystoneGem, baseY: keystone.position.y });

  // Runas brilhantes ao longo do arco, instanciadas (1 draw call).
  const runeSides = eco ? [0.4] : [0.4, -0.4];
  const runesPerSide = eco ? 5 : 9;
  const archRunes = new THREE.InstancedMesh(
    regGeo(new THREE.BoxGeometry(0.22, 0.4, 0.07)),
    glowMat,
    runeSides.length * runesPerSide
  );
  archRunes.name = 'portal_arch_runes';
  const dummy = new THREE.Object3D();
  let runeIndex = 0;
  for (const z of runeSides) {
    for (let i = 0; i < runesPerSide; i++) {
      const a = (Math.PI * (i + 0.5)) / runesPerSide;
      dummy.position.set(
        Math.cos(a) * archRadius,
        archCenterY + Math.sin(a) * archRadius * archScaleY,
        z
      );
      dummy.rotation.set(0, 0, a - Math.PI / 2);
      dummy.scale.set(i % 3 === 1 ? 0.65 : 1, 1, 1);
      dummy.updateMatrix();
      archRunes.setMatrixAt(runeIndex++, dummy.matrix);
    }
  }
  archRunes.instanceMatrix.needsUpdate = true;
  group.add(archRunes);

  // Vórtice de energia girando no meio do arco, na cor do destino.
  const vortexTex = regTex(createVortexTexture(color));
  const vortexMat = regMat(
    new THREE.MeshBasicMaterial({
      map: vortexTex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const vortex = new THREE.Mesh(regGeo(new THREE.CircleGeometry(2.0, 36)), vortexMat);
  vortex.name = 'portal_vortex';
  vortex.position.set(0, 2.85, 0);
  group.add(vortex);

  let vortexInner: THREE.Mesh | null = null;
  if (!eco) {
    const innerMat = regMat(
      new THREE.MeshBasicMaterial({
        map: vortexTex,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    vortexInner = new THREE.Mesh(regGeo(new THREE.CircleGeometry(1.35, 30)), innerMat);
    vortexInner.name = 'portal_vortex_inner';
    vortexInner.position.set(0, 2.85, 0.08);
    group.add(vortexInner);
  }

  const vortexRing = new THREE.Mesh(regGeo(new THREE.TorusGeometry(2.05, 0.08, 6, 40)), glowMat);
  vortexRing.name = 'portal_vortex_ring';
  vortexRing.position.set(0, 2.85, 0);
  group.add(vortexRing);

  // Partículas de energia subindo ao redor do vórtice.
  const particleCount = eco ? 24 : 72;
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    const a = (i / particleCount) * Math.PI * 2 + (i % 7) * 0.37;
    const radius = 0.7 + ((i * 37) % 17) / 10;
    positions[i * 3] = Math.cos(a) * radius;
    positions[i * 3 + 1] = 1.1 + ((i * 53) % 41) / 10;
    positions[i * 3 + 2] = Math.sin(a) * radius * 0.55;
  }
  const particleGeo = regGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(
    particleGeo,
    regMat(
      new THREE.PointsMaterial({
        color,
        size: 0.16,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    )
  );
  particles.name = 'portal_particles';
  const particleGroup = new THREE.Group();
  particleGroup.name = 'portal_particle_group';
  particleGroup.add(particles);
  group.add(particleGroup);

  return {
    group,
    vortex,
    vortexInner,
    spinGroups: [floorRunes, particleGroup],
    crystals,
    glowMat,
    particleCount,
  };
}
