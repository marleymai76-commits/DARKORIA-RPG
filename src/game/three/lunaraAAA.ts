import * as THREE from 'three';
import { PlayerEntity } from '../engine';
import { HeroShowcaseAction } from './kaelAAA';
import { computeBloomEmissiveIntensity } from './materials';

export interface LunaraPbrTextures {
  midnightArmorColor: THREE.CanvasTexture;
  midnightArmorBump: THREE.CanvasTexture;
  midnightArmorRoughness: THREE.CanvasTexture;
  silverFiligreeBump: THREE.CanvasTexture;
  purpleCloakColor: THREE.CanvasTexture;
  arcaneSparkSprite: THREE.CanvasTexture;
  arcaneRingTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export interface LunaraAAAHeroHandle {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  weaponPivot: THREE.Group;
  cape: THREE.Group;
  shieldDome: THREE.Group;
  auraRing: THREE.Mesh;
  hitFlashMeshes: THREE.MeshStandardMaterial[];
  specialSpinTimer: number;
  lastSpecialCooldown: number;
  deathProgress: number;
  setShowcaseAction: (action: HeroShowcaseAction) => void;
  update: (player: PlayerEntity, elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createLunaraPbrTextures(
  anisotropy: number,
  isMobileEco: boolean
): LunaraPbrTextures {
  const res = isMobileEco ? 256 : 512;
  const maxAniso = Math.min(isMobileEco ? 2 : 8, Math.max(1, anisotropy));

  // 1. Dark-Blue & Silver Engraved Fantasy Armor PBR Color Map
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = res;
  colorCanvas.height = res;
  const cCtx = colorCanvas.getContext('2d')!;
  const randA = makeSeededRand(51923);

  const grad = cCtx.createLinearGradient(0, 0, 0, res);
  grad.addColorStop(0, '#224477');
  grad.addColorStop(0.5, '#152c52');
  grad.addColorStop(1, '#0c1b36');
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, res, res);

  // Subtle brushed twilight steel sheen
  for (let i = 0; i < 360; i++) {
    const y = randA() * res;
    const alpha = 0.03 + randA() * 0.045;
    cCtx.strokeStyle =
      randA() > 0.48
        ? `rgba(165, 210, 255, ${alpha})`
        : `rgba(8, 16, 36, ${alpha * 1.4})`;
    cCtx.lineWidth = 1;
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(res, y + (randA() - 0.5) * 3);
    cCtx.stroke();
  }

  // Delicate elven silver filigree arcs & lunar scrollwork
  cCtx.strokeStyle = 'rgba(203, 213, 225, 0.22)';
  cCtx.lineWidth = Math.max(1.2, res / 240);
  for (let row = 0; row < 4; row++) {
    const cy = (row + 0.5) * (res / 4);
    cCtx.beginPath();
    for (let x = 0; x <= res; x += 12) {
      const yy = cy + Math.sin((x / res) * Math.PI * 4) * (res * 0.045);
      if (x === 0) cCtx.moveTo(x, yy);
      else cCtx.lineTo(x, yy);
    }
    cCtx.stroke();
  }

  // Soft Ambient Occlusion vignette
  const aoGrad = cCtx.createRadialGradient(
    res * 0.5,
    res * 0.5,
    res * 0.18,
    res * 0.5,
    res * 0.5,
    res * 0.72
  );
  aoGrad.addColorStop(0, 'rgba(0,0,0,0)');
  aoGrad.addColorStop(1, 'rgba(4, 10, 24, 0.36)');
  cCtx.fillStyle = aoGrad;
  cCtx.fillRect(0, 0, res, res);

  const midnightArmorColor = new THREE.CanvasTexture(colorCanvas);
  midnightArmorColor.colorSpace = THREE.SRGBColorSpace;
  midnightArmorColor.wrapS = THREE.RepeatWrapping;
  midnightArmorColor.wrapT = THREE.RepeatWrapping;
  midnightArmorColor.anisotropy = maxAniso;

  // 2. Armor Bump & Roughness Maps
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = res;
  bumpCanvas.height = res;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, res, res);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = res;
  roughCanvas.height = res;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = '#4a4a4a'; // Smooth satin-polished steel (~0.29)
  rCtx.fillRect(0, 0, res, res);

  bCtx.strokeStyle = '#bcbcbc';
  bCtx.lineWidth = Math.max(1.5, res / 180);
  rCtx.strokeStyle = '#262626'; // Shinier engraved silver channels
  rCtx.lineWidth = Math.max(1.5, res / 180);
  for (let row = 0; row < 4; row++) {
    const cy = (row + 0.5) * (res / 4);
    bCtx.beginPath();
    rCtx.beginPath();
    for (let x = 0; x <= res; x += 12) {
      const yy = cy + Math.sin((x / res) * Math.PI * 4) * (res * 0.045);
      if (x === 0) {
        bCtx.moveTo(x, yy);
        rCtx.moveTo(x, yy);
      } else {
        bCtx.lineTo(x, yy);
        rCtx.lineTo(x, yy);
      }
    }
    bCtx.stroke();
    rCtx.stroke();
  }

  const midnightArmorBump = new THREE.CanvasTexture(bumpCanvas);
  midnightArmorBump.wrapS = THREE.RepeatWrapping;
  midnightArmorBump.wrapT = THREE.RepeatWrapping;
  midnightArmorBump.anisotropy = maxAniso;

  const midnightArmorRoughness = new THREE.CanvasTexture(roughCanvas);
  midnightArmorRoughness.wrapS = THREE.RepeatWrapping;
  midnightArmorRoughness.wrapT = THREE.RepeatWrapping;
  midnightArmorRoughness.anisotropy = maxAniso;

  // 3. Silver Filigree Bump
  const silCanvas = document.createElement('canvas');
  silCanvas.width = 256;
  silCanvas.height = 256;
  const sCtx = silCanvas.getContext('2d')!;
  sCtx.fillStyle = '#808080';
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.strokeStyle = '#dadada';
  sCtx.lineWidth = 2.5;
  for (let y = 16; y < 256; y += 28) {
    sCtx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const yy = y + Math.cos((x / 24) * Math.PI) * 5;
      if (x === 0) sCtx.moveTo(x, yy);
      else sCtx.lineTo(x, yy);
    }
    sCtx.stroke();
  }
  const silverFiligreeBump = new THREE.CanvasTexture(silCanvas);
  silverFiligreeBump.wrapS = THREE.RepeatWrapping;
  silverFiligreeBump.wrapT = THREE.RepeatWrapping;

  // 4. Purple Magic Cloak & Twilight Tabard Texture (with silver-cyan border & crescent motifs)
  const cloakCanvas = document.createElement('canvas');
  cloakCanvas.width = 256;
  cloakCanvas.height = 512;
  const clCtx = cloakCanvas.getContext('2d')!;
  const clGrad = clCtx.createLinearGradient(0, 0, 0, 512);
  clGrad.addColorStop(0, '#4c1d95');
  clGrad.addColorStop(0.55, '#3b126b');
  clGrad.addColorStop(1, '#1e083d');
  clCtx.fillStyle = clGrad;
  clCtx.fillRect(0, 0, 256, 512);

  // Fine woven velvet shimmer
  clCtx.strokeStyle = 'rgba(196, 181, 253, 0.05)';
  clCtx.lineWidth = 1;
  for (let y = 0; y < 512; y += 5) {
    clCtx.beginPath();
    clCtx.moveTo(0, y);
    clCtx.lineTo(256, y);
    clCtx.stroke();
  }

  // Silver-cyan twilight embroidery edges
  clCtx.strokeStyle = '#cbd5e1';
  clCtx.lineWidth = 8;
  clCtx.strokeRect(12, 12, 232, 488);
  clCtx.strokeStyle = '#38bdf8';
  clCtx.lineWidth = 2.5;
  clCtx.strokeRect(24, 24, 208, 464);

  // Subtle crescent moon & twilight star emblems down center
  clCtx.strokeStyle = '#7dd3fc';
  clCtx.lineWidth = 4;
  for (const cy of [120, 260, 400]) {
    clCtx.beginPath();
    clCtx.arc(128, cy, 24, 0.4, Math.PI * 1.65);
    clCtx.stroke();
    clCtx.beginPath();
    clCtx.moveTo(128, cy - 12);
    clCtx.lineTo(135, cy);
    clCtx.lineTo(128, cy + 12);
    clCtx.lineTo(121, cy);
    clCtx.closePath();
    clCtx.stroke();
  }
  const purpleCloakColor = new THREE.CanvasTexture(cloakCanvas);
  purpleCloakColor.colorSpace = THREE.SRGBColorSpace;
  purpleCloakColor.anisotropy = maxAniso;

  // 5. Luminous Cyan-Blue Arcane Spark Sprite
  const sparkCanvas = document.createElement('canvas');
  sparkCanvas.width = 64;
  sparkCanvas.height = 64;
  const spCtx = sparkCanvas.getContext('2d')!;
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,1)');
  spGrad.addColorStop(0.32, 'rgba(186,230,253,0.92)');
  spGrad.addColorStop(0.68, 'rgba(56,189,248,0.45)');
  spGrad.addColorStop(1, 'rgba(59,130,246,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const arcaneSparkSprite = new THREE.CanvasTexture(sparkCanvas);
  arcaneSparkSprite.colorSpace = THREE.SRGBColorSpace;

  // 6. Bow Firing Arcane Magic Rune Ring
  const ringCanvas = document.createElement('canvas');
  ringCanvas.width = 256;
  ringCanvas.height = 256;
  const rnCtx = ringCanvas.getContext('2d')!;
  rnCtx.clearRect(0, 0, 256, 256);
  rnCtx.strokeStyle = '#7dd3fc';
  rnCtx.lineWidth = 4;
  rnCtx.beginPath();
  rnCtx.arc(128, 128, 110, 0, Math.PI * 2);
  rnCtx.stroke();
  rnCtx.lineWidth = 2;
  rnCtx.strokeStyle = '#e0f2fe';
  rnCtx.beginPath();
  rnCtx.arc(128, 128, 86, 0, Math.PI * 2);
  rnCtx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rnCtx.beginPath();
    rnCtx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
    rnCtx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
    rnCtx.stroke();
  }
  const arcaneRingTexture = new THREE.CanvasTexture(ringCanvas);
  arcaneRingTexture.colorSpace = THREE.SRGBColorSpace;

  return {
    midnightArmorColor,
    midnightArmorBump,
    midnightArmorRoughness,
    silverFiligreeBump,
    purpleCloakColor,
    arcaneSparkSprite,
    arcaneRingTexture,
    dispose: () => {
      midnightArmorColor.dispose();
      midnightArmorBump.dispose();
      midnightArmorRoughness.dispose();
      silverFiligreeBump.dispose();
      purpleCloakColor.dispose();
      arcaneSparkSprite.dispose();
      arcaneRingTexture.dispose();
    },
  };
}

/**
 * Builds an articulated swallowtail segment for Lunara's flowing purple twilight cape.
 */
function createTwilightCapeSegmentGeo(
  topHalfW: number,
  botHalfW: number,
  height: number,
  forkedHem: boolean
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-topHalfW, 0);
  s.lineTo(topHalfW, 0);
  s.lineTo(botHalfW, -height);
  if (forkedHem) {
    // Graceful pointed twilight swallowtail silhouette
    s.lineTo(botHalfW * 0.62, -height * 1.18);
    s.lineTo(botHalfW * 0.18, -height * 0.86);
    s.lineTo(0, -height * 1.24);
    s.lineTo(-botHalfW * 0.18, -height * 0.86);
    s.lineTo(-botHalfW * 0.62, -height * 1.18);
    s.lineTo(-botHalfW, -height);
  } else {
    s.lineTo(-botHalfW, -height);
  }
  s.closePath();

  return new THREE.ExtrudeGeometry(s, {
    depth: 0.024,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
}

/**
 * Builds Lunara's sculpted crescent elven shoulder pauldron wing.
 */
function createElvenPauldronGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.18, -0.08);
  s.quadraticCurveTo(-0.18, 0.14, 0.02, 0.18);
  s.quadraticCurveTo(0.22, 0.22, 0.34, 0.1);
  s.quadraticCurveTo(0.18, -0.04, 0.12, -0.14);
  s.quadraticCurveTo(-0.04, -0.14, -0.18, -0.08);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.2,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geo.center();
  return geo;
}

/**
 * Builds Lunara — Arqueira Caçadora do Crepúsculo AAA 3D Hero Rig:
 * - Agile, balanced feminine dark-fantasy archer anatomy
 * - Midnight-blue & silver metallic PBR fantasy armor with lunar crest core
 * - Exclusive twilight ranger hood + silver moon-crest circlet + glowing sapphire eyes
 * - Back leather/silver quiver with arcane-tipped arrows
 * - 3-segment physical flowing purple magic cape
 * - Legendary recurve arcane longbow with pulsing blue energy veins, animated drawing
 *   bowstring, glowing magic arrow nock, charge rune ring, and streaking fired energy arrows!
 * - Full animations: Idle, Walk, Run, Attack, Skill (Flecha Mágica), Victory (+ Damage/Combat)
 */
export function buildLunaraAAAHeroRig(
  pbr: LunaraPbrTextures,
  shadowPlaneGeo: THREE.BufferGeometry,
  shadowMat: THREE.Material,
  castShadows: boolean,
  isMobileEco: boolean
): LunaraAAAHeroHandle {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const hitFlashMeshes: THREE.MeshStandardMaterial[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T, flashable = false): T => {
    ownedMats.push(m);
    if (flashable && m instanceof THREE.MeshStandardMaterial) {
      hitFlashMeshes.push(m);
    }
    return m;
  };
  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx = 1,
    sy = 1,
    sz = 1,
    px = 0,
    py = 0,
    pz = 0
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(px, py, pz);
    m.castShadow = castShadows;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- PBR Materials ---
  const blueArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.midnightArmorColor,
      roughnessMap: pbr.midnightArmorRoughness,
      bumpMap: pbr.midnightArmorBump,
      bumpScale: 0.032,
      roughness: 0.3,
      metalness: 0.82,
    }),
    true
  );

  const navyLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x101c34,
      roughness: 0.72,
      metalness: 0.25,
    }),
    true
  );

  const silverTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdbe6f2,
      roughness: 0.2,
      metalness: 0.94,
      bumpMap: pbr.silverFiligreeBump,
      bumpScale: 0.02,
    }),
    true
  );

  const purpleCapeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: pbr.purpleCloakColor,
      roughness: 0.76,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
    true
  );

  const hoodPurpleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x451a78,
      roughness: 0.78,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
    true
  );

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6c8b4,
      roughness: 0.64,
      metalness: 0.04,
    }),
    true
  );

  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1b3a,
      roughness: 0.52,
      metalness: 0.18,
    }),
    true
  );

  const cyanGlowCol = new THREE.Color(0x38bdf8);
  const cyanGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: cyanGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(cyanGlowCol, 1.85, 2.3, 4.8),
      roughness: 0.12,
      metalness: 0.15,
    })
  );

  const violetGlowCol = new THREE.Color(0xc084fc);
  const violetGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf3e8ff,
      emissive: violetGlowCol,
      emissiveIntensity: computeBloomEmissiveIntensity(violetGlowCol, 1.65, 2.0, 4.2),
      roughness: 0.14,
      metalness: 0.15,
    })
  );

  // --- Shared Local Geometries ---
  const boxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const sphereGeo = trackGeo(new THREE.SphereGeometry(0.5, 16, 12));
  const cylGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
  const coneGeo = trackGeo(new THREE.ConeGeometry(0.5, 1, 10));
  const octaGeo = trackGeo(new THREE.OctahedronGeometry(0.5, 0));
  const torusGeo = trackGeo(new THREE.TorusGeometry(0.5, 0.075, 10, 28));
  const limbCapGeo = trackGeo(new THREE.CapsuleGeometry(0.095, 0.35, 6, 12));

  // Lithe Athletic Archer Cuirass (sculpted waist-to-shoulder taper)
  const archerCuirassGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.22, 0.02),
        new THREE.Vector2(0.2, 0.18), // Slim tapered waist
        new THREE.Vector2(0.27, 0.42),
        new THREE.Vector2(0.32, 0.6), // Sculpted chest contour
        new THREE.Vector2(0.27, 0.74),
        new THREE.Vector2(0.16, 0.8),
      ],
      18
    )
  );

  // Sleek Ranger Greave / Bracer Cuff
  const greaveGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.115, 0.17),
        new THREE.Vector2(0.135, 0.36),
        new THREE.Vector2(0.105, 0.39),
      ],
      12
    )
  );

  // Exclusive Draped Twilight Archer Hood
  const rangerHoodGeo = trackGeo(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.32, -0.22),
        new THREE.Vector2(0.29, 0.02),
        new THREE.Vector2(0.26, 0.19),
        new THREE.Vector2(0.16, 0.32),
        new THREE.Vector2(0.02, 0.41),
      ],
      16
    )
  );

  const pauldronGeo = trackGeo(createElvenPauldronGeo());

  // --- Ground Contact Shadow & Combat Aura Ring ---
  const contactShadow = new THREE.Mesh(shadowPlaneGeo, shadowMat);
  contactShadow.position.y = 0.015;
  contactShadow.scale.set(0.92, 1, 0.92);
  root.add(contactShadow);

  const auraGeo = trackGeo(new THREE.RingGeometry(0.68, 0.82, 36));
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.y = 0.038;
  root.add(auraRing);

  // --- 1. ATHLETIC ARMORED LEGS, KNEE GUARDS & SLEEK RANGER BOOTS ---
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.16, 0.72, 0);

    // Fitted midnight-blue thigh leggings + silver strap + thigh plate
    addMesh(leg, limbCapGeo, navyLeatherMat, 0.98, 1.08, 1.02, 0, -0.22, 0);
    addMesh(leg, boxGeo, blueArmorMat, 0.15, 0.24, 0.18, side * 0.03, -0.16, 0.03);
    const thighStrap = addMesh(leg, torusGeo, silverTrimMat, 0.22, 0.22, 0.22, 0, -0.18, 0);
    thighStrap.rotation.x = Math.PI / 2;

    // Pointed silver-trimmed elven knee guard
    const knee = addMesh(leg, octaGeo, silverTrimMat, 0.17, 0.21, 0.17, 0, -0.32, 0.095);
    knee.rotation.x = 0.18;
    addMesh(leg, octaGeo, cyanGlowMat, 0.065, 0.095, 0.065, 0, -0.32, 0.165);

    // Sleek armored dark-blue shin greave with silver crest ridge
    addMesh(leg, greaveGeo, blueArmorMat, 0.98, 1.12, 1.02, 0, -0.68, 0.01);
    addMesh(leg, boxGeo, silverTrimMat, 0.035, 0.34, 0.05, 0, -0.5, 0.13);
    const bootTopRim = addMesh(leg, torusGeo, silverTrimMat, 0.23, 0.23, 0.24, 0, -0.37, 0);
    bootTopRim.rotation.x = Math.PI / 2;

    // Agile armored archer boot with sculpted silver toe cap
    addMesh(leg, boxGeo, blueArmorMat, 0.18, 0.13, 0.36, 0, -0.66, 0.07);
    addMesh(leg, sphereGeo, silverTrimMat, 0.18, 0.12, 0.2, 0, -0.66, 0.21);
    addMesh(leg, boxGeo, navyLeatherMat, 0.16, 0.11, 0.12, 0, -0.66, -0.09);

    return leg;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  bodyPivot.add(leftLeg, rightLeg);

  // --- 2. DARK-BLUE & SILVER FANTASY CUIRASS + TWILIGHT SPLIT TABARD ---
  addMesh(bodyPivot, archerCuirassGeo, blueArmorMat, 1.04, 1.02, 0.86, 0, 0.68, 0);

  // Sculpted silver filigree breastplate ribs & collar V-trim
  for (const side of [-1, 1] as const) {
    const chestPlate = addMesh(bodyPivot, boxGeo, blueArmorMat, 0.23, 0.22, 0.14, side * 0.13, 1.16, 0.2);
    chestPlate.rotation.set(-0.16, -side * 0.22, side * 0.1);
    const silverV = addMesh(bodyPivot, boxGeo, silverTrimMat, 0.28, 0.032, 0.05, side * 0.14, 1.32, 0.21);
    silverV.rotation.set(0, -side * 0.24, -side * 0.28);
  }

  // Luminous Lunar Sapphire Chest Core framed in Silver
  const chestRing = addMesh(bodyPivot, torusGeo, silverTrimMat, 0.22, 0.22, 0.24, 0, 1.16, 0.26);
  chestRing.rotation.z = Math.PI / 4;
  const chestGem = addMesh(bodyPivot, octaGeo, cyanGlowMat, 0.11, 0.16, 0.09, 0, 1.16, 0.28);

  // Silver-Trimmed Utility Belt + Twilight Gem Buckle
  const belt = addMesh(bodyPivot, torusGeo, navyLeatherMat, 0.56, 0.48, 0.65, 0, 0.74, 0);
  belt.rotation.x = Math.PI / 2;
  const beltSilver = addMesh(bodyPivot, torusGeo, silverTrimMat, 0.58, 0.5, 0.24, 0, 0.74, 0);
  beltSilver.rotation.x = Math.PI / 2;
  addMesh(bodyPivot, octaGeo, silverTrimMat, 0.16, 0.16, 0.09, 0, 0.74, 0.25);
  addMesh(bodyPivot, octaGeo, cyanGlowMat, 0.09, 0.12, 0.08, 0, 0.74, 0.29);

  // Flowing Split Purple-and-Silver Ranger Skirt / Hip Tassets
  const tabardGeo = trackGeo(new THREE.PlaneGeometry(0.28, 0.56, 2, 4));
  const frontTabard = addMesh(bodyPivot, tabardGeo, purpleCapeMat, 1, 1, 1, 0, 0.44, 0.24);
  frontTabard.rotation.x = -0.1;

  for (const side of [-1, 1] as const) {
    const hipWing = new THREE.Group();
    hipWing.position.set(side * 0.27, 0.68, 0.01);
    hipWing.rotation.z = side * 0.18;
    addMesh(hipWing, boxGeo, blueArmorMat, 0.055, 0.3, 0.26, 0, -0.14, 0);
    addMesh(hipWing, boxGeo, silverTrimMat, 0.068, 0.032, 0.28, 0, -0.28, 0);
    bodyPivot.add(hipWing);
  }

  // --- 3. ASYMMETRIC ORNATE ARCHER PAULDRONS (Larger Shielding Bow Shoulder) ---
  const shoulderX = 0.42;
  for (const side of [-1, 1] as const) {
    const isBowSide = side === -1;
    const pScale = isBowSide ? 1.05 : 0.78;
    const pGroup = new THREE.Group();
    pGroup.position.set(side * shoulderX, 1.33, 0);
    pGroup.rotation.z = -side * 0.22;

    addMesh(pGroup, pauldronGeo, blueArmorMat, side * pScale, pScale, pScale * 1.15, side * 0.05, 0.05, 0);
    addMesh(pGroup, pauldronGeo, silverTrimMat, side * pScale * 1.06, pScale * 1.06, 0.34, side * 0.05, 0.06, 0.1);
    if (isBowSide) {
      // Swept silver crescent blade fin & glowing cyan gem on bow-facing pauldron
      const crescentFin = addMesh(pGroup, coneGeo, silverTrimMat, 0.075, 0.3, 0.075, -0.22, 0.22, 0);
      crescentFin.rotation.z = 0.58;
      addMesh(pGroup, octaGeo, cyanGlowMat, 0.075, 0.11, 0.075, -0.04, 0.06, 0.16);
    }
    bodyPivot.add(pGroup);
  }

  // --- 4. BACK QUIVER WITH GLOWING ARCANE ARROWS ---
  const quiverGroup = new THREE.Group();
  quiverGroup.position.set(0.18, 1.12, -0.27);
  quiverGroup.rotation.z = 0.38;
  quiverGroup.rotation.x = 0.08;
  addMesh(quiverGroup, cylGeo, navyLeatherMat, 0.19, 0.66, 0.19, 0, 0, 0);
  const qBandTop = addMesh(quiverGroup, torusGeo, silverTrimMat, 0.21, 0.21, 0.32, 0, 0.28, 0);
  qBandTop.rotation.x = Math.PI / 2;
  const qBandBot = addMesh(quiverGroup, torusGeo, silverTrimMat, 0.2, 0.2, 0.28, 0, -0.22, 0);
  qBandBot.rotation.x = Math.PI / 2;

  const arrowOffsets = [
    [-0.04, -0.02],
    [0.04, -0.02],
    [0, 0.04],
    [-0.03, 0.03],
    [0.03, 0.03],
  ];
  for (const [ax, az] of arrowOffsets) {
    addMesh(quiverGroup, cylGeo, silverTrimMat, 0.022, 0.32, 0.022, ax, 0.42, az);
    addMesh(quiverGroup, coneGeo, cyanGlowMat, 0.05, 0.09, 0.05, ax, 0.56, az);
  }
  bodyPivot.add(quiverGroup);

  // --- 5. EXCLUSIVE TWILIGHT ARCHER HOOD + SILVER CRESCENT CIRCLET ---
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0.02);

  // Sculpted face & dark-indigo swept hair framing the cheeks
  addMesh(head, sphereGeo, skinMat, 0.35, 0.4, 0.36, 0, 0, 0.01);
  addMesh(head, sphereGeo, hairMat, 0.38, 0.4, 0.38, 0, 0.03, -0.04);

  // Exclusive Draped Purple Twilight Hood with Silver Embroidered Rim
  const hood = addMesh(head, rangerHoodGeo, hoodPurpleMat, 0.96, 1.02, 1.12, 0, 0.06, -0.05);
  hood.rotation.x = -0.1;
  // Pointed rear hood tail
  const hoodTail = addMesh(head, coneGeo, hoodPurpleMat, 0.22, 0.42, 0.22, 0, 0.16, -0.28);
  hoodTail.rotation.x = -1.1;

  // Silver Moon-Crest Diadem / Ranger Brow Guard
  const browRim = addMesh(head, torusGeo, silverTrimMat, 0.42, 0.42, 0.28, 0, 0.12, 0.03);
  browRim.rotation.x = Math.PI / 2 - 0.15;
  addMesh(head, octaGeo, cyanGlowMat, 0.065, 0.11, 0.06, 0, 0.15, 0.22);

  // Piercing Glowing Sapphire-Cyan Archer Eyes
  for (const side of [-1, 1] as const) {
    addMesh(head, sphereGeo, cyanGlowMat, 0.065, 0.038, 0.045, side * 0.075, 0.035, 0.185);
  }

  // Lower twilight half-mask / scarf around chin & neck
  const scarf = addMesh(head, torusGeo, hoodPurpleMat, 0.42, 0.42, 0.72, 0, -0.13, 0.01);
  scarf.rotation.x = Math.PI / 2;

  bodyPivot.add(head);

  // --- 6. 3-SEGMENT PHYSICAL FLOWING PURPLE MAGIC CAPE ---
  const cape = new THREE.Group();
  cape.position.set(0, 1.4, -0.2);

  for (const side of [-1, 1] as const) {
    addMesh(cape, octaGeo, silverTrimMat, 0.12, 0.12, 0.1, side * 0.24, -0.01, 0.06);
    addMesh(cape, sphereGeo, cyanGlowMat, 0.05, 0.05, 0.05, side * 0.24, -0.01, 0.11);
  }

  const capeUpperGeo = trackGeo(createTwilightCapeSegmentGeo(0.28, 0.38, 0.44, false));
  const capeMidGeo = trackGeo(createTwilightCapeSegmentGeo(0.38, 0.48, 0.46, false));
  const capeLowerGeo = trackGeo(createTwilightCapeSegmentGeo(0.48, 0.56, 0.52, true));

  const capeSeg1 = new THREE.Group();
  capeSeg1.rotation.x = 0.14;
  addMesh(capeSeg1, capeUpperGeo, purpleCapeMat, 1, 1, 1, 0, 0, -0.02);
  addMesh(capeSeg1, boxGeo, silverTrimMat, 0.56, 0.036, 0.045, 0, -0.01, -0.01);

  const capeSeg2 = new THREE.Group();
  capeSeg2.position.set(0, -0.43, 0);
  addMesh(capeSeg2, capeMidGeo, purpleCapeMat, 1, 1, 1, 0, 0, 0);
  capeSeg1.add(capeSeg2);

  const capeSeg3 = new THREE.Group();
  capeSeg3.position.set(0, -0.45, 0);
  addMesh(capeSeg3, capeLowerGeo, purpleCapeMat, 1, 1, 1, 0, 0, 0);
  capeSeg2.add(capeSeg3);

  cape.add(capeSeg1);
  bodyPivot.add(cape);

  // --- 7. ARTICULATED ARCHER ARMS, BRACERS & GLOVES ---
  const buildArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * (shoulderX + 0.03), 1.27, 0);

    addMesh(arm, limbCapGeo, navyLeatherMat, 0.86, 0.92, 0.86, 0, -0.19, 0);
    addMesh(arm, octaGeo, silverTrimMat, 0.14, 0.14, 0.14, side * 0.03, -0.32, -0.03);
    // Detailed metallic archer bracer (extra reinforced wrist guard on left bow hand)
    addMesh(arm, greaveGeo, blueArmorMat, 0.86, 0.94, 0.86, 0, -0.58, 0);
    const cuff = addMesh(arm, torusGeo, silverTrimMat, 0.21, 0.21, 0.24, 0, -0.54, 0);
    cuff.rotation.x = Math.PI / 2;
    if (side === -1) {
      addMesh(arm, boxGeo, silverTrimMat, 0.04, 0.26, 0.12, 0.08, -0.45, 0.04);
    }
    // Fitted archer glove with silver knuckle strip
    addMesh(arm, boxGeo, navyLeatherMat, 0.14, 0.15, 0.16, 0, -0.62, 0.02);
    addMesh(arm, boxGeo, silverTrimMat, 0.15, 0.035, 0.1, 0, -0.61, 0.09);

    return arm;
  };
  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Keep weaponPivot on rightArm for HeroRig3D interface compatibility (used for draw/skill aura)
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.6, 0.08);
  rightArm.add(weaponPivot);

  // --- 8. LEGENDARY ARCANE LONGBOW (Mounted on Left Hand) ---
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, -0.58, 0.14);
  leftArm.add(bowGroup);

  // Swept Recurve Legendary Bow Curve
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.84, -0.22),
    new THREE.Vector3(0, -0.54, 0.18),
    new THREE.Vector3(0, -0.2, 0.08),
    new THREE.Vector3(0, 0, 0.14),
    new THREE.Vector3(0, 0.2, 0.08),
    new THREE.Vector3(0, 0.54, 0.18),
    new THREE.Vector3(0, 0.84, -0.22),
  ]);
  const bowLimbGeo = trackGeo(new THREE.TubeGeometry(bowCurve, 28, 0.042, 8, false));
  addMesh(bowGroup, bowLimbGeo, blueArmorMat);

  // Pulsing Blue Arcane Energy Vein running along the outer bow curve
  const bowEnergyGeo = trackGeo(new THREE.TubeGeometry(bowCurve, 28, 0.022, 6, false));
  const bowEnergyMesh = addMesh(bowGroup, bowEnergyGeo, cyanGlowMat, 1, 1, 1, 0, 0, 0.032);

  // Ornate Silver Riser Guard + Glowing Sapphire Bow Core
  addMesh(bowGroup, boxGeo, silverTrimMat, 0.09, 0.34, 0.14, 0, 0, 0.13);
  const bowCoreGem = addMesh(bowGroup, octaGeo, cyanGlowMat, 0.11, 0.18, 0.11, 0, 0, 0.21);

  // Sculpted Silver Crescent Wing Tips at Top & Bottom of Bow
  for (const ySign of [-1, 1] as const) {
    const tipBlade = addMesh(bowGroup, coneGeo, silverTrimMat, 0.08, 0.3, 0.14, 0, ySign * 0.9, -0.26);
    tipBlade.rotation.x = ySign * -0.52;
    addMesh(bowGroup, octaGeo, cyanGlowMat, 0.065, 0.065, 0.065, 0, ySign * 0.78, -0.14);
  }

  // Animated 2-Segment Luminous Bowstring (pulls back cleanly when drawing!)
  const stringTopMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    })
  );
  const stringSegGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 1, 6));
  const stringTopMesh = new THREE.Mesh(stringSegGeo, stringTopMat);
  const stringBotMesh = new THREE.Mesh(stringSegGeo, stringTopMat);
  bowGroup.add(stringTopMesh, stringBotMesh);

  // Nocked Glowing Energy Arrow (visible & charging during idle/attack/skill!)
  const nockedArrowGroup = new THREE.Group();
  const arrowShaft = addMesh(nockedArrowGroup, cylGeo, cyanGlowMat, 0.026, 1.04, 0.026, 0, 0, 0.42);
  arrowShaft.rotation.x = Math.PI / 2;
  const arrowHead = addMesh(nockedArrowGroup, coneGeo, cyanGlowMat, 0.095, 0.24, 0.095, 0, 0, 0.98);
  arrowHead.rotation.x = Math.PI / 2;
  // Energy fletching fins
  for (const rotZ of [0, Math.PI / 2]) {
    const fin = addMesh(nockedArrowGroup, boxGeo, violetGlowMat, 0.09, 0.018, 0.16, 0, 0, -0.02);
    fin.rotation.z = rotZ;
  }
  bowGroup.add(nockedArrowGroup);

  // Expanding Arcane Charge & Muzzle Ring right in front of the Bow Riser
  const chargeRingGeo = trackGeo(new THREE.PlaneGeometry(0.95, 0.95));
  const chargeRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: pbr.arcaneRingTexture,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const chargeRingMesh = new THREE.Mesh(chargeRingGeo, chargeRingMat);
  chargeRingMesh.position.set(0, 0, 0.44);
  bowGroup.add(chargeRingMesh);

  // Fired Magic Arrow Volley (up to 3 luminous streaking arrows for Attack & Skill)
  const firedArrows: {
    group: THREE.Group;
    mat: THREE.MeshBasicMaterial;
    offsetAngle: number;
  }[] = [];
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group();
    const fMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: i === 1 ? 0xe0f2fe : 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const fShaft = new THREE.Mesh(cylGeo, fMat);
    fShaft.scale.set(0.032, 1.25, 0.032);
    fShaft.rotation.x = Math.PI / 2;
    const fTip = new THREE.Mesh(coneGeo, fMat);
    fTip.scale.set(0.11, 0.26, 0.11);
    fTip.rotation.x = Math.PI / 2;
    fTip.position.z = 0.68;
    fg.add(fShaft, fTip);
    fg.visible = false;
    bowGroup.add(fg);
    firedArrows.push({
      group: fg,
      mat: fMat,
      offsetAngle: (i - 1) * 0.22,
    });
  }

  // Luminous Particles Swirling along the Bow & Arrowhead (zero per-frame alloc)
  const BOW_MOTES = isMobileEco ? 10 : 18;
  const bMotePos = new Float32Array(BOW_MOTES * 3);
  const bMotePhase = new Float32Array(BOW_MOTES);
  for (let i = 0; i < BOW_MOTES; i++) {
    bMotePhase[i] = (i / BOW_MOTES) * Math.PI * 2;
  }
  const bMoteGeo = trackGeo(new THREE.BufferGeometry());
  const bMoteAttr = new THREE.BufferAttribute(bMotePos, 3);
  bMoteGeo.setAttribute('position', bMoteAttr);
  const bMoteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.115,
      map: pbr.arcaneSparkSprite,
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    })
  );
  const bowMotes = new THREE.Points(bMoteGeo, bMoteMat);
  bowGroup.add(bowMotes);

  // --- 9. PROTECTIVE ARCANE SHIELD DOME (Combat Compatibility) ---
  const shieldDome = new THREE.Group();
  shieldDome.position.y = 1.02;
  shieldDome.visible = false;
  const domeGeo = trackGeo(new THREE.IcosahedronGeometry(1.22, 1));
  const domeWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const domeShellMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  shieldDome.add(new THREE.Mesh(domeGeo, domeWireMat), new THREE.Mesh(domeGeo, domeShellMat));
  root.add(shieldDome);

  // Reusable scratch vectors for zero-GC dynamic bowstring alignment
  const _topTip = new THREE.Vector3(0, 0.84, -0.22);
  const _botTip = new THREE.Vector3(0, -0.84, -0.22);
  const _nockPt = new THREE.Vector3();
  const _midPt = new THREE.Vector3();
  const _segDir = new THREE.Vector3();
  const _upVec = new THREE.Vector3(0, 1, 0);

  const updateBowstring = (pullAmount: number) => {
    _nockPt.set(0, 0, -0.22 - pullAmount * 0.56);

    // Top half of string
    _midPt.addVectors(_topTip, _nockPt).multiplyScalar(0.5);
    _segDir.subVectors(_nockPt, _topTip);
    const lenTop = _segDir.length();
    stringTopMesh.position.copy(_midPt);
    stringTopMesh.scale.set(1, lenTop, 1);
    stringTopMesh.quaternion.setFromUnitVectors(_upVec, _segDir.normalize());

    // Bottom half of string
    _midPt.addVectors(_botTip, _nockPt).multiplyScalar(0.5);
    _segDir.subVectors(_nockPt, _botTip);
    const lenBot = _segDir.length();
    stringBotMesh.position.copy(_midPt);
    stringBotMesh.scale.set(1, lenBot, 1);
    stringBotMesh.quaternion.setFromUnitVectors(_upVec, _segDir.normalize());
  };

  // --- Animation State ---
  let showcaseAction: HeroShowcaseAction = 'idle';
  let actionElapsed = 0;
  let animSpeedRatio = 0;
  let prevHitFlashTimer = 0;
  let prevHeroHp = -1;
  let heroFlashCountdown = 0;
  let heroRecoilZ = 0;
  let heroRecoilPitch = 0;

  const rig: LunaraAAAHeroHandle = {
    root,
    bodyPivot,
    head,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponPivot,
    cape,
    shieldDome,
    auraRing,
    hitFlashMeshes,
    specialSpinTimer: 0,
    lastSpecialCooldown: 0,
    deathProgress: 0,
    setShowcaseAction: (action: HeroShowcaseAction) => {
      if (showcaseAction !== action) {
        showcaseAction = action;
        actionElapsed = 0;
      }
      if (action === 'damage') {
        heroFlashCountdown = 0.14;
        heroRecoilZ = -0.26;
        heroRecoilPitch = -0.22;
      }
    },
    update: (player: PlayerEntity, elapsedSec: number, dt: number) => {
      if (dt <= 0) return;
      actionElapsed += dt;
      const targetYaw = Math.PI / 2 - player.facingAngle;

      if (player.specialCooldown > rig.lastSpecialCooldown + 1.5) {
        rig.specialSpinTimer = 0.52;
      }
      rig.lastSpecialCooldown = player.specialCooldown;
      if (rig.specialSpinTimer > 0) {
        rig.specialSpinTimer = Math.max(0, rig.specialSpinTimer - dt);
      }

      // Hit feedback detection
      const heroHitNow =
        (prevHeroHp > 0 && player.hp < prevHeroHp) ||
        player.hitFlashTimer > prevHitFlashTimer + 0.002;
      if (heroHitNow) {
        heroFlashCountdown = 0.08;
        heroRecoilZ = -0.28;
        heroRecoilPitch = -0.22;
      }
      prevHeroHp = player.hp;
      prevHitFlashTimer = player.hitFlashTimer;
      if (heroFlashCountdown > 0) {
        heroFlashCountdown = Math.max(0, heroFlashCountdown - dt);
      }
      heroRecoilZ = THREE.MathUtils.damp(heroRecoilZ, 0, 14, dt);
      heroRecoilPitch = THREE.MathUtils.damp(heroRecoilPitch, 0, 14, dt);

      // Articulated Death Fall (Combat)
      if (player.hp <= 0) {
        rig.deathProgress = Math.min(1, rig.deathProgress + dt * 2.2);
        const ease = 1 - Math.pow(1 - rig.deathProgress, 2);
        bodyPivot.rotation.set(-ease * Math.PI * 0.48, ease * 0.25, ease * 0.18);
        bodyPivot.position.set(0, -ease * 0.44, 0);
        leftArm.rotation.set(-ease * 0.85, 0, -ease * 0.9);
        rightArm.rotation.set(-ease * 0.7, 0, ease * 0.95);
        leftLeg.rotation.x = ease * 0.35;
        rightLeg.rotation.x = -ease * 0.25;
        head.rotation.x = -ease * 0.45;
        auraRing.visible = false;
        shieldDome.visible = false;
        return;
      }
      rig.deathProgress = 0;
      auraRing.visible = true;
      root.rotation.y = targetYaw;

      // Determine Movement Speed (Combat OR Showcase Walk / Run)
      const combatSpeed = Math.hypot(player.vx, player.vy);
      const isShowcaseWalk = showcaseAction === 'walk' && combatSpeed < 8;
      const isShowcaseRun = (showcaseAction === 'run' || showcaseAction === 'move') && combatSpeed < 8;
      const refSpeed = Math.max(150, player.moveSpeed);
      const rawSpeedRatio = isShowcaseRun
        ? 1.15
        : isShowcaseWalk
          ? 0.52
          : combatSpeed > 8
            ? THREE.MathUtils.clamp(combatSpeed / refSpeed, 0.15, 1.35)
            : 0;
      animSpeedRatio = THREE.MathUtils.damp(animSpeedRatio, rawSpeedRatio, 13, dt);
      const moveWeight = Math.min(1, animSpeedRatio);
      const idleWeight = 1 - moveWeight;

      const phase = isShowcaseRun
        ? elapsedSec * 11.2
        : isShowcaseWalk
          ? elapsedSec * 6.4
          : player.walkPhase;
      const breath = Math.sin(elapsedSec * 2.45);
      const stride = Math.sin(phase) * (isShowcaseWalk ? 0.52 : 0.82) * animSpeedRatio;

      // Graceful Default Idle / Walk / Run Joint Poses
      let targetLeftLegX = stride;
      let targetRightLegX = -stride;
      let targetLeftLegZ = -0.04 * idleWeight;
      let targetRightLegZ = 0.04 * idleWeight;

      let targetLeftArmX = -0.32 - stride * 0.48 + breath * 0.04 * idleWeight;
      let targetLeftArmY = 0.18 * idleWeight;
      let targetLeftArmZ = -0.14 * idleWeight;
      let targetRightArmX = stride * 0.56 - breath * 0.045 * idleWeight;
      let targetRightArmY = -0.08 * idleWeight;
      let targetRightArmZ = 0.12 * idleWeight;

      let targetTorsoPitch =
        (isShowcaseRun ? 0.24 : 0.12) * animSpeedRatio +
        breath * 0.022 * idleWeight +
        heroRecoilPitch;
      let targetTorsoTwist = Math.sin(phase) * 0.14 * animSpeedRatio + 0.12 * idleWeight;
      let targetTorsoRoll = Math.cos(phase) * 0.045 * animSpeedRatio;
      let targetBodyY =
        Math.abs(Math.sin(phase)) * (isShowcaseRun ? 0.15 : 0.08) * animSpeedRatio +
        (0.015 + breath * 0.025) * idleWeight;

      let bowPull = 0;
      let arrowVisible = true;
      let chargeRingOpacity = 0;
      let chargeRingScale = 0.6;
      let energyBoost = 0;
      let fireProgress = -1; // 0..1 while arrows streak out
      let fireVolleyCount = 1;

      // 1. ATTACK (Draw Bow & Shoot Glowing Magic Arrow)
      const isShowcaseAttack = showcaseAction === 'attack' && player.swingAnimTimer <= 0;
      if (player.swingAnimTimer > 0 || isShowcaseAttack) {
        const cycleDur = isShowcaseAttack ? 1.35 : 0.22;
        const p = isShowcaseAttack
          ? (actionElapsed % cycleDur) / cycleDur
          : 1 - player.swingAnimTimer / 0.22;

        if (isShowcaseAttack) {
          // Draw phase (0..0.55) -> Crisp Release & Arrow Flight (0.55..0.95) -> Recover
          if (p < 0.55) {
            const draw = Math.sin((p / 0.55) * (Math.PI / 2));
            bowPull = draw * 0.92;
            targetTorsoTwist = 0.52 * draw;
            targetLeftArmX = -1.48;
            targetLeftArmY = -0.45 * draw;
            targetRightArmX = -1.38 + draw * 0.36;
            targetRightArmY = -0.58 * draw;
            targetRightArmZ = 0.28 * draw;
            chargeRingOpacity = draw * 0.72;
            chargeRingScale = 0.45 + draw * 0.45;
            energyBoost = draw * 0.9;
          } else {
            const rel = (p - 0.55) / 0.45;
            bowPull = Math.max(0, 1 - rel * 6) * 0.3;
            arrowVisible = rel > 0.55;
            targetTorsoTwist = 0.52 * (1 - rel * 0.35);
            targetLeftArmX = -1.48 - Math.max(0, 0.12 - rel * 0.4);
            targetLeftArmY = -0.45;
            targetRightArmX = -1.05 + rel * 0.35;
            targetRightArmY = -0.25;
            fireProgress = Math.min(1, rel * 1.45);
            fireVolleyCount = 1;
            chargeRingOpacity = Math.max(0, (1 - rel * 2.4) * 0.9);
            chargeRingScale = 0.9 + rel * 0.85;
            energyBoost = Math.max(0, 1 - rel * 1.6);
          }
        } else {
          // Crisp combat shot
          const draw = Math.sin(p * Math.PI);
          bowPull = draw * 0.85;
          targetLeftArmX = -1.48;
          targetRightArmX = -1.32 + draw * 0.65;
          targetRightArmY = -0.35 * draw;
          targetTorsoTwist = 0.44 - draw * 0.14;
          targetTorsoPitch += 0.06;
          chargeRingOpacity = draw * 0.6;
          chargeRingScale = 0.6 + draw * 0.4;
          energyBoost = draw * 0.85;
          if (p > 0.5) {
            fireProgress = (p - 0.5) * 2;
            fireVolleyCount = 1;
          }
        }
      } else if (showcaseAction === 'skill' || rig.specialSpinTimer > 0) {
        // 2. SKILL (Chuva Arcana / Empowered Triple Magic Arrow Burst)
        const cycleDur = 1.65;
        const p =
          rig.specialSpinTimer > 0
            ? 1 - rig.specialSpinTimer / 0.52
            : (actionElapsed % cycleDur) / cycleDur;

        if (p < 0.58) {
          const ch = Math.pow(p / 0.58, 0.85);
          bowPull = ch * 1.05;
          targetBodyY = 0.08 + Math.sin(ch * Math.PI * 0.5) * 0.16; // Slight arcane hover lift
          targetTorsoPitch = -0.14 * ch;
          targetTorsoTwist = 0.56 * ch;
          targetLeftArmX = -1.68;
          targetLeftArmY = -0.46 * ch;
          targetRightArmX = -1.52 + ch * 0.4;
          targetRightArmY = -0.62 * ch;
          targetRightArmZ = 0.34 * ch;
          chargeRingOpacity = 0.35 + ch * 0.65;
          chargeRingScale = 0.65 + ch * 0.8;
          energyBoost = 0.5 + ch * 1.1;
        } else {
          const rel = (p - 0.58) / 0.42;
          bowPull = Math.max(0, 1 - rel * 7) * 0.35;
          arrowVisible = rel > 0.62;
          targetBodyY = 0.24 * (1 - rel);
          targetTorsoPitch = -0.14 * (1 - rel);
          targetTorsoTwist = 0.56 * (1 - rel * 0.4);
          targetLeftArmX = -1.68 - Math.max(0, 0.18 - rel * 0.5);
          targetLeftArmY = -0.46;
          targetRightArmX = -1.1 + rel * 0.45;
          fireProgress = Math.min(1, rel * 1.45);
          fireVolleyCount = 3;
          chargeRingOpacity = Math.max(0, (1 - rel * 2.0) * 1.0);
          chargeRingScale = 1.4 + rel * 0.9;
          energyBoost = Math.max(0.2, 1.5 - rel * 1.4);
        }
      } else if (showcaseAction === 'victory') {
        // 3. VICTORY (Heroic Twilight Huntress Triumph Pose)
        const vPulse = Math.sin(elapsedSec * 3.0);
        targetBodyY = 0.04 + vPulse * 0.025;
        targetLeftLegX = -0.14;
        targetRightLegX = 0.14;
        targetLeftLegZ = -0.09;
        targetRightLegZ = 0.09;
        targetTorsoPitch = -0.08;
        targetTorsoTwist = -0.16;
        // Raise Legendary Arcane Longbow triumphantly overhead
        targetLeftArmX = -2.48 + vPulse * 0.06;
        targetLeftArmY = -0.22;
        targetLeftArmZ = -0.35;
        // Right hand poised at hip / radiant gesture
        targetRightArmX = -0.42;
        targetRightArmY = 0.28;
        targetRightArmZ = 0.42;
        chargeRingOpacity = 0.55 + vPulse * 0.2;
        chargeRingScale = 0.85 + vPulse * 0.1;
        energyBoost = 1.1;
      } else if (showcaseAction === 'damage') {
        const dmgT = actionElapsed % 1.2;
        if (dmgT < 0.08) heroFlashCountdown = 0.08;
        const stagger = dmgT < 0.35 ? Math.sin((dmgT / 0.35) * Math.PI) : 0;
        targetTorsoPitch = -0.3 * stagger;
        targetTorsoTwist = -0.24 * stagger;
        targetTorsoRoll = 0.16 * stagger;
        targetRightArmZ = 0.16 + 0.4 * stagger;
        targetLeftArmZ = -0.14 - 0.35 * stagger;
      }

      // Breathing & Hit Squash
      const hitSquash = heroFlashCountdown > 0 ? 0.06 : 0;
      const breathScaleY = 1 + breath * 0.018 * idleWeight - hitSquash;
      const breathScaleXZ = 1 - breath * 0.009 * idleWeight + hitSquash * 0.8;
      bodyPivot.scale.set(breathScaleXZ, breathScaleY, breathScaleXZ);

      // Smooth Framerate-Independent Damping
      const jointLambda = player.swingAnimTimer > 0 || isShowcaseAttack || showcaseAction === 'skill' ? 22 : 14;
      leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, targetLeftLegX, 16, dt);
      rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, targetRightLegX, 16, dt);
      leftLeg.rotation.z = THREE.MathUtils.damp(leftLeg.rotation.z, targetLeftLegZ, 14, dt);
      rightLeg.rotation.z = THREE.MathUtils.damp(rightLeg.rotation.z, targetRightLegZ, 14, dt);

      leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, targetLeftArmX, jointLambda, dt);
      leftArm.rotation.y = THREE.MathUtils.damp(leftArm.rotation.y, targetLeftArmY, jointLambda, dt);
      leftArm.rotation.z = THREE.MathUtils.damp(leftArm.rotation.z, targetLeftArmZ, 14, dt);
      rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, targetRightArmX, jointLambda, dt);
      rightArm.rotation.y = THREE.MathUtils.damp(rightArm.rotation.y, targetRightArmY, jointLambda, dt);
      rightArm.rotation.z = THREE.MathUtils.damp(rightArm.rotation.z, targetRightArmZ, 14, dt);

      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, targetBodyY, 16, dt);
      bodyPivot.position.z = heroRecoilZ;
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetTorsoPitch, 16, dt);
      bodyPivot.rotation.y = THREE.MathUtils.damp(bodyPivot.rotation.y, targetTorsoTwist, 16, dt);
      bodyPivot.rotation.z = THREE.MathUtils.damp(bodyPivot.rotation.z, targetTorsoRoll, 15, dt);

      // Head Gaze Stabilization (locks onto target when aiming bow!)
      const targetHeadY =
        -bodyPivot.rotation.y * 0.78 +
        (showcaseAction === 'idle' ? Math.sin(elapsedSec * 1.3) * 0.09 : 0);
      const targetHeadX =
        showcaseAction === 'victory'
          ? -0.18
          : -bodyPivot.rotation.x * 0.35 + breath * 0.025 * idleWeight;
      head.rotation.y = THREE.MathUtils.damp(head.rotation.y, targetHeadY, 14, dt);
      head.rotation.x = THREE.MathUtils.damp(head.rotation.x, targetHeadX, 14, dt);

      // Physical 3-Segment Flowing Purple Magic Cape Wave
      const windAmp =
        (isShowcaseRun ? 0.56 : 0.25 + animSpeedRatio * 0.28) * moveWeight +
        (showcaseAction === 'victory' || showcaseAction === 'skill' ? 0.24 : 0.1) * idleWeight;
      const windSpeed = isShowcaseRun ? 8.2 : moveWeight > 0.2 ? 5.2 : 2.5;
      const w1 = Math.sin(elapsedSec * windSpeed);
      const w2 = Math.sin(elapsedSec * windSpeed - 0.85);
      const w3 = Math.sin(elapsedSec * windSpeed - 1.7);

      capeSeg1.rotation.x = THREE.MathUtils.damp(capeSeg1.rotation.x, 0.14 + windAmp + w1 * 0.08, 10, dt);
      capeSeg1.rotation.z = THREE.MathUtils.damp(capeSeg1.rotation.z, Math.cos(elapsedSec * 1.7) * 0.04, 10, dt);
      capeSeg2.rotation.x = THREE.MathUtils.damp(capeSeg2.rotation.x, 0.08 + windAmp * 0.6 + w2 * 0.13, 10, dt);
      capeSeg2.rotation.z = THREE.MathUtils.damp(capeSeg2.rotation.z, Math.sin(elapsedSec * 2.0 - 0.6) * 0.055, 10, dt);
      capeSeg3.rotation.x = THREE.MathUtils.damp(capeSeg3.rotation.x, 0.06 + windAmp * 0.45 + w3 * 0.17, 10, dt);
      capeSeg3.rotation.z = THREE.MathUtils.damp(capeSeg3.rotation.z, Math.cos(elapsedSec * 2.3 - 1.2) * 0.065, 10, dt);

      frontTabard.rotation.x = -0.1 + Math.max(0, stride * 0.36) + Math.sin(elapsedSec * 2.3) * 0.025;

      // Bowstring Pull + Nocked Magic Arrow + Charge Ring + Streaking Fired Arrows
      updateBowstring(bowPull);
      nockedArrowGroup.visible = arrowVisible;
      nockedArrowGroup.position.set(0, 0, -0.22 - bowPull * 0.56);

      chargeRingMesh.visible = chargeRingOpacity > 0.02;
      if (chargeRingMesh.visible) {
        chargeRingMat.opacity = chargeRingOpacity;
        chargeRingMesh.scale.setScalar(chargeRingScale);
        chargeRingMesh.rotation.z = elapsedSec * 3.8;
      }

      // Animate Fired Energy Arrows streaking out of the bow
      for (let i = 0; i < firedArrows.length; i++) {
        const fa = firedArrows[i];
        const activeArrow =
          fireProgress >= 0 &&
          fireProgress < 1 &&
          (fireVolleyCount === 3 || i === 1);
        fa.group.visible = activeArrow;
        if (activeArrow) {
          const dist = 0.5 + fireProgress * 2.6;
          fa.group.position.set(Math.sin(fa.offsetAngle) * dist * 0.55, 0, dist);
          fa.group.rotation.y = fa.offsetAngle;
          fa.mat.opacity = (1 - fireProgress) * 0.95;
        }
      }

      // Luminous Bow Energy Pulse & Orbiting Sapphire Sparks
      const pulse = 0.85 + Math.sin(elapsedSec * 3.2) * 0.18 + energyBoost * 0.55;
      cyanGlowMat.emissiveIntensity =
        computeBloomEmissiveIntensity(cyanGlowCol, 1.85, 2.3, 4.8) * pulse;
      bowCoreGem.rotation.y = elapsedSec * 2.6;
      bowEnergyMesh.scale.setScalar(1 + Math.sin(elapsedSec * 4.5) * 0.015);
      chestGem.scale.setScalar(1 + Math.sin(elapsedSec * 2.8) * 0.04);

      const mArr = bMoteAttr.array as Float32Array;
      for (let i = 0; i < BOW_MOTES; i++) {
        const idx = i * 3;
        const t = ((elapsedSec * (0.55 + energyBoost * 0.45) + i / BOW_MOTES) % 1);
        const y = -0.82 + t * 1.64;
        const a = bMotePhase[i] + elapsedSec * (2.4 + energyBoost * 1.8);
        const r = 0.08 + Math.sin(t * Math.PI) * (0.1 + energyBoost * 0.08);
        mArr[idx] = Math.cos(a) * r;
        mArr[idx + 1] = y;
        mArr[idx + 2] = 0.12 + Math.sin(a) * r;
      }
      bMoteAttr.needsUpdate = true;

      // Shield Dome (Combat)
      const shieldOn = player.shieldTimer > 0 || player.invulnerableTimer > 0;
      shieldDome.visible = shieldOn;
      if (shieldOn) {
        shieldDome.rotation.y = elapsedSec * 1.9;
        shieldDome.rotation.x = Math.sin(elapsedSec * 2.4) * 0.25;
        shieldDome.scale.setScalar(1 + Math.sin(elapsedSec * 8) * 0.03);
      }
      auraRing.rotation.z = elapsedSec * 0.65;

      // Crisp 80ms Emissive Hit Flash
      const flashActive = heroFlashCountdown > 0;
      const flashHex = heroFlashCountdown > 0.04 ? 0xffffff : 0xef4444;
      const flashInt = heroFlashCountdown > 0.04 ? 1.85 : 1.45;
      for (let i = 0; i < hitFlashMeshes.length; i++) {
        const m = hitFlashMeshes[i];
        if (flashActive) {
          m.emissive.setHex(flashHex);
          m.emissiveIntensity = flashInt;
        } else {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    },
    dispose: () => {
      ownedGeos.forEach((g) => g.dispose());
      ownedMats.forEach((m) => m.dispose());
    },
  };

  return rig;
}
