import * as THREE from 'three';

export interface CreatureGeometryBank {
  // Anatomical skulls, jaws & organic limbs
  humanoidCraniumGeo: THREE.BufferGeometry;
  beastCraniumGeo: THREE.BufferGeometry;
  jawGeo: THREE.BufferGeometry;
  fangGeo: THREE.BufferGeometry;
  curvedHornGeo: THREE.BufferGeometry;
  elderAntlerGeo: THREE.BufferGeometry;
  pointedEarGeo: THREE.BufferGeometry;
  eyeOrbGeo: THREE.BufferGeometry;

  // Anatomical torsos & skeletal structures
  muscularTorsoGeo: THREE.BufferGeometry;
  gauntTorsoGeo: THREE.BufferGeometry;
  ribcageGeo: THREE.BufferGeometry;
  pelvisGeo: THREE.BufferGeometry;
  pauldronGeo: THREE.BufferGeometry;
  limbUpperGeo: THREE.BufferGeometry;
  limbForearmGeo: THREE.BufferGeometry;
  jointBridgeGeo: THREE.BufferGeometry;
  clawedHandGeo: THREE.BufferGeometry;
  tatteredRobeGeo: THREE.BufferGeometry;
  hoodedCowlGeo: THREE.BufferGeometry;
  capeGeo: THREE.BufferGeometry;

  // Canine / Shadow Wolf anatomy
  wolfTorsoGeo: THREE.BufferGeometry;
  wolfHeadGeo: THREE.BufferGeometry;
  wolfJawGeo: THREE.BufferGeometry;
  wolfLegGeo: THREE.BufferGeometry;
  wolfTailGeo: THREE.BufferGeometry;

  // Arachnid / Giant Spider anatomy
  spiderThoraxGeo: THREE.BufferGeometry;
  spiderAbdomenGeo: THREE.BufferGeometry;
  spiderCheliceraGeo: THREE.BufferGeometry;
  spiderLegUpperGeo: THREE.BufferGeometry;
  spiderLegLowerGeo: THREE.BufferGeometry;

  // Dragon, Seraph & Elemental / Colossus anatomy
  dragonSkullGeo: THREE.BufferGeometry;
  dragonJawGeo: THREE.BufferGeometry;
  dragonTorsoGeo: THREE.BufferGeometry;
  dragonNeckGeo: THREE.BufferGeometry;
  dragonTailGeo: THREE.BufferGeometry;
  dragonSpineGeo: THREE.BufferGeometry;
  dragonScalePlateGeo: THREE.BufferGeometry;
  dragonWingInnerGeo: THREE.BufferGeometry;
  dragonWingOuterGeo: THREE.BufferGeometry;
  seraphWingGeo: THREE.BufferGeometry;
  crystalMonolithGeo: THREE.BufferGeometry;
  rockBustGeo: THREE.BufferGeometry;
  eldritchTentacleGeo: THREE.BufferGeometry;

  // Detailed dark-fantasy weapons & crowns
  cleaverBladeGeo: THREE.BufferGeometry;
  warAxeBladeGeo: THREE.BufferGeometry;
  warhammerHeadGeo: THREE.BufferGeometry;
  greatswordBladeGeo: THREE.BufferGeometry;
  scytheBladeGeo: THREE.BufferGeometry;
  serratedDaggerGeo: THREE.BufferGeometry;
  spikedClubGeo: THREE.BufferGeometry;
  spikedBucklerGeo: THREE.BufferGeometry;
  jaggedCrownGeo: THREE.BufferGeometry;
  seraphHaloGeo: THREE.BufferGeometry;
  lanternCageGeo: THREE.BufferGeometry;
  orbRingGeo: THREE.BufferGeometry;

  dispose: () => void;
}

function buildSculptedCranium(snoutDepth: number, browRidge: number, segsW: number, segsH: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.24, segsW, segsH);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.24;
    const ny = v.y / 0.24;
    const nz = v.z / 0.24;

    // Taper lower jaw/chin, widen parietal cranium
    if (ny < 0) {
      v.x *= 0.8 + (1 + ny) * 0.18;
    } else {
      v.x *= 0.96 + Math.sin(ny * Math.PI) * 0.08;
    }

    // Elongate depth slightly
    v.z *= 1.12;

    // Prominent brow shelf
    if (nz > 0.3 && ny > 0.06 && ny < 0.42) {
      v.z += browRidge * Math.cos(nx * 1.1);
    }

    // Recessed orbital eye sockets
    if (nz > 0.48 && ny > -0.14 && ny < 0.16 && Math.abs(nx) > 0.16 && Math.abs(nx) < 0.72) {
      const eyeCenter = Math.abs(Math.abs(nx) - 0.41);
      const socketMask = Math.max(0, 1 - eyeCenter / 0.28) * (1 - Math.abs(ny) / 0.18);
      v.z -= socketMask * 0.055;
    }

    // Snout/maxilla forward projection
    if (nz > 0.35 && ny < 0.04 && ny > -0.68 && Math.abs(nx) < 0.58) {
      v.z += snoutDepth * (1 - Math.abs(nx) * 0.7);
      v.y -= 0.015;
    }

    // Cheekbone definition
    if (nz > 0.22 && ny > -0.26 && ny < -0.02 && Math.abs(nx) > 0.48) {
      v.x += Math.sign(v.x) * 0.025;
      v.z += 0.022;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedTorso(
  waistR: number,
  chestR: number,
  shoulderR: number,
  chestBulgeZ: number,
  segs: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(shoulderR, waistR, 0.84, segs, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const t = (v.y + 0.42) / 0.84; // 0 bottom .. 1 top
    const profile =
      t < 0.35
        ? THREE.MathUtils.lerp(waistR, waistR * 0.96, t / 0.35)
        : t < 0.76
          ? THREE.MathUtils.lerp(waistR * 0.96, chestR, (t - 0.35) / 0.41)
          : THREE.MathUtils.lerp(chestR, shoulderR * 0.76, (t - 0.76) / 0.24);
    const rad = Math.hypot(v.x, v.z) || 0.0001;
    const targetScale = profile / rad;
    // Keep top/bottom caps closed properly
    if (rad > 0.001) {
      const nX = v.x / rad;
      const nZ = v.z / rad;
      v.x = nX * profile;
      // Anatomical depth compression + pectoral forward swell & spine ridge in back
      const depthMul = 0.72 + (nZ > 0 ? chestBulgeZ * Math.sin(t * Math.PI) : -0.04 * Math.sin(t * Math.PI));
      v.z = nZ * profile * depthMul;
      // Subtle sternum groove
      if (nZ > 0.78 && Math.abs(nX) < 0.28 && t > 0.45 && t < 0.85) {
        v.z -= 0.02;
      }
      // Subtle rib ridge on lower chest
      if (t > 0.22 && t < 0.55) {
        v.x *= 1 + Math.sin(t * 28) * 0.018;
      }
    } else {
      void targetScale;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildClawedHandGeo(): THREE.BufferGeometry {
  // Sculpted 3D palm + arched 5-talon paw/hand in one watertight mesh
  const geo = new THREE.SphereGeometry(0.072, 18, 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.072;
    const ny = v.y / 0.072;
    const nz = v.z / 0.072;

    // Flatten dorsal-palmar depth slightly and widen across knuckles
    v.x *= 1.16;
    v.z *= 0.62;
    v.y *= 1.18;

    // Metacarpal taper near wrist (+Y)
    if (ny > 0.25) {
      const wristT = (ny - 0.25) / 0.75;
      v.x *= 1 - wristT * 0.34;
    }

    // 4 primary forward/downward curved claw digits along -Y
    if (ny < -0.15) {
      const fingerT = Math.min(1, (-ny - 0.15) / 0.85);
      // 4 finger lobes across nx in [-0.85, 0.85]
      const fingerWave = Math.pow(Math.max(0, Math.cos((nx * 3.8) * Math.PI * 0.5)), 2.2);
      const digitExtension = fingerT * (0.048 + fingerWave * 0.068);
      v.y -= digitExtension;
      // Natural predatory curl toward palm (+Z)
      v.z += Math.pow(fingerT, 1.55) * (0.022 + fingerWave * 0.036);
      // Taper digit tips into claws
      if (fingerT > 0.55 && fingerWave < 0.25) {
        v.y += (fingerT - 0.55) * 0.032;
      }
    }

    // Lateral opposable thumb/dewclaw lobe on inner side
    if (nx < -0.45 && ny > -0.35 && ny < 0.25) {
      const thumbMask = Math.min(1, (-nx - 0.45) / 0.55) * (1 - Math.abs(ny + 0.05) / 0.35);
      if (thumbMask > 0) {
        v.x -= thumbMask * 0.042;
        v.y -= thumbMask * 0.032;
        v.z += thumbMask * 0.028;
      }
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedJawGeo(segsW: number, segsH: number): THREE.BufferGeometry {
  // Sculpted U-shaped mandible (anterior chin + lateral rami + dental alveolar ridge)
  const geo = new THREE.SphereGeometry(0.125, segsW, segsH);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.125;
    const ny = v.y / 0.125;
    const nz = v.z / 0.125;

    v.x *= 0.94;
    v.y *= 0.72;
    v.z *= 1.18;

    // Taper anterior chin slightly while accentuating mandibular symphysis
    if (nz > 0.1) {
      v.x *= 1 - nz * 0.28;
      if (ny < -0.15 && Math.abs(nx) < 0.45) {
        v.z += 0.022;
        v.y -= 0.014;
      }
    } else {
      // Flared mandibular angles at rear
      v.x *= 1.06;
    }

    // Concave oral basin inside superior face
    if (ny > 0.15 && Math.abs(nx) < 0.52 && nz > -0.25 && nz < 0.65) {
      const basinMask = (1 - Math.abs(nx) / 0.52) * Math.min(1, (ny - 0.15) / 0.65);
      v.y -= basinMask * 0.036;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildDragonSkullGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.28, 18, 14);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x / 0.28;
    const ny = v.y / 0.28;
    const nz = v.z / 0.28;

    // Elongate forward into a snarling reptilian muzzle
    if (nz > 0) {
      const snoutT = nz;
      v.z *= 1.95;
      v.x *= 1 - snoutT * 0.56;
      v.y *= 1 - snoutT * 0.42;
      // Snout nasal ridge
      if (ny > 0.12 && Math.abs(nx) < 0.35) {
        v.y += 0.032 * (1 - snoutT * 0.4);
      }
    } else {
      // Flared back skull plates
      v.x *= 1.15;
      v.z *= 1.05;
    }

    // Brow horn bosses
    if (ny > 0.22 && nz > -0.2 && nz < 0.35 && Math.abs(nx) > 0.36) {
      v.y += 0.048;
      v.x += Math.sign(v.x) * 0.035;
    }

    // Recessed eye sockets
    if (nz > 0.12 && nz < 0.48 && ny > -0.1 && ny < 0.25 && Math.abs(nx) > 0.45) {
      v.x -= Math.sign(v.x) * 0.045;
    }

    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildWolfHeadGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.22, 16, 12);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nz = v.z / 0.22;
    const ny = v.y / 0.22;
    if (nz > 0) {
      v.z *= 1.72;
      v.x *= 1 - nz * 0.54;
      v.y *= 1 - nz * 0.46;
      if (ny > 0) v.y -= nz * 0.025;
    } else {
      v.x *= 1.06;
    }
    if (Math.abs(v.x) > 0.08 && nz > 0.12 && nz < 0.45 && ny > -0.05 && ny < 0.24) {
      v.x -= Math.sign(v.x) * 0.028;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildCrystalMonolithGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.58);
  shape.lineTo(0.22, -0.22);
  shape.lineTo(0.18, 0.26);
  shape.lineTo(0.03, 0.62);
  shape.lineTo(-0.16, 0.34);
  shape.lineTo(-0.24, -0.14);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.055,
    bevelThickness: 0.065,
  });
  geo.center();
  return geo;
}

function buildRockBustGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.46, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Broad shoulder crags + tapered waist
    if (v.y > 0) {
      v.x *= 1.24;
      v.z *= 0.88;
    } else {
      v.x *= 0.82;
      v.z *= 0.78;
    }
    const ripple = Math.sin(v.x * 11 + v.y * 7) * 0.035 + Math.cos(v.z * 13) * 0.025;
    v.addScaledVector(v.clone().normalize(), ripple);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertex-sculpted muscular creature limb (upper arm/thigh, forearm/shin, or digitigrade wolf leg)
 * replacing plain uniform CylinderGeometry pipes.
 */
function buildSculptedCreatureLimbGeo(
  kind: 'upper' | 'forearm' | 'wolf_leg',
  segs: number
): THREE.BufferGeometry {
  const len = kind === 'upper' ? 0.46 : kind === 'forearm' ? 0.42 : 0.48;
  const geo = new THREE.CylinderGeometry(1, 1, len, segs, 7, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const t = THREE.MathUtils.clamp((y + len * 0.5) / len, 0, 1); // 0 bottom .. 1 top

    let rx = 0.08;
    let rz = 0.08;
    let zOff = 0;

    if (kind === 'upper') {
      const deltoid = Math.exp(-Math.pow((t - 0.8) / 0.22, 2)) * 0.026;
      const bicep = Math.exp(-Math.pow((t - 0.5) / 0.24, 2)) * 0.018;
      rx = THREE.MathUtils.lerp(0.072, 0.112, t) + deltoid;
      rz = THREE.MathUtils.lerp(0.078, 0.12, t) + deltoid + bicep;
    } else if (kind === 'forearm') {
      const brachi = Math.exp(-Math.pow((t - 0.68) / 0.25, 2)) * 0.022;
      rx = THREE.MathUtils.lerp(0.052, 0.084, Math.pow(t, 0.72)) + brachi;
      rz = THREE.MathUtils.lerp(0.056, 0.088, Math.pow(t, 0.72)) + brachi;
    } else {
      // Digitigrade wolf leg: broad upper thigh, tapered hock bend backward, forward paw curve
      const thighFlare = Math.exp(-Math.pow((t - 0.8) / 0.24, 2)) * 0.028;
      rx = THREE.MathUtils.lerp(0.038, 0.074, Math.pow(t, 0.8)) + thighFlare * 0.6;
      rz = THREE.MathUtils.lerp(0.044, 0.088, Math.pow(t, 0.8)) + thighFlare;
      zOff = -Math.sin(t * Math.PI * 1.15) * 0.042;
      if (t < 0.16) {
        zOff += (0.16 - t) * 0.24;
      }
    }

    const rad = Math.hypot(x, z);
    if (rad > 0.0001) {
      x = (x / rad) * rx;
      z = (z / rad) * rz + zOff;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved tapered chitinous arachnid leg segment (femur arch or pointed tarsus claw).
 */
function buildTaperedSpiderLegGeo(isUpper: boolean): THREE.BufferGeometry {
  const curve = isUpper
    ? new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.26, 0),
        new THREE.Vector3(0.04, 0.02, 0),
        new THREE.Vector3(0, 0.28, 0),
      ])
    : new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.34, 0),
        new THREE.Vector3(0.03, 0.0, 0),
        new THREE.Vector3(-0.02, -0.34, 0),
      ]);
  const tubSegs = 8;
  const radSegs = 6;
  const geo = new THREE.TubeGeometry(curve, tubSegs, 1.0, radSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubSegs; i++) {
    const u = i / tubSegs;
    curve.getPointAt(u, center);
    const chitinRing = 1.0 + Math.sin(u * Math.PI * 6) * 0.08;
    const baseR = isUpper
      ? THREE.MathUtils.lerp(0.048, 0.036, u)
      : THREE.MathUtils.lerp(0.035, 0.01, Math.pow(u, 0.9));
    const r = baseR * chitinRing;
    for (let j = 0; j <= radSegs; j++) {
      const idx = i * (radSegs + 1) + j;
      if (idx < pos.count) {
        v.fromBufferAttribute(pos, idx);
        v.sub(center).multiplyScalar(r).add(center);
        pos.setXYZ(idx, v.x, v.y, v.z);
      }
    }
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Vertex-sculpted bipedal Dragon Boss torso with sternal keel, ribcage flare & pinched waist.
 */
function buildSculptedBossDragonTorsoGeo(segs: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.42, Math.max(12, segs), Math.max(10, segs - 1));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const yNorm = THREE.MathUtils.clamp(y / 0.42, -1, 1);
    y = (yNorm + 1) * 0.64; // 0 .. 1.28 height matching original Lathe range

    // Width & depth profile: pelvic base -> pinched waist -> broad chest -> tapered shoulders
    const wScale =
      yNorm < -0.2
        ? THREE.MathUtils.lerp(0.55, 0.72, (yNorm + 1) / 0.8)
        : yNorm < 0.55
          ? THREE.MathUtils.lerp(0.72, 1.08, (yNorm + 0.2) / 0.75)
          : THREE.MathUtils.lerp(1.08, 0.52, (yNorm - 0.55) / 0.45);
    x *= wScale;
    z *= wScale * 0.86;

    // Prominent anterior sternal keel & scapula ridges
    if (z > 0.04 && yNorm > -0.1 && yNorm < 0.7) {
      const keel = Math.max(0, 1 - Math.abs(x) / 0.24) * Math.sin(((yNorm + 0.1) / 0.8) * Math.PI);
      z += keel * 0.1;
    }
    if (z < -0.04 && Math.abs(x) < 0.06) {
      z += 0.022; // Dorsal spine groove
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Contoured 3D cambered bat/dragon wing membrane for boss dragons & gargoyles/demons.
 */
function buildContouredBossWingGeo(spanX: number, chordZ: number, archY: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(spanX, chordZ, 10, 6);
  geo.rotateX(-Math.PI / 2);
  geo.translate(spanX * 0.5, 0, -chordZ * 0.34);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(x / spanX, 0, 1);
    const v = THREE.MathUtils.clamp((-z + chordZ * 0.16) / chordZ, 0, 1);
    const sweepZ = u * chordZ * 0.2 - v * chordZ * (0.48 + Math.sin(u * Math.PI * 0.9) * 0.38);
    const scallop =
      v > 0.72
        ? Math.pow(Math.abs(Math.sin(u * Math.PI * 3)), 0.72) * 0.15 * chordZ * ((v - 0.72) / 0.28)
        : 0;
    const camberY =
      Math.sin(u * Math.PI) * archY +
      Math.sin(v * Math.PI) * 0.11 * spanX * (0.4 + u * 0.6);
    pos.setXYZ(i, x * (1 + v * 0.08), camberY, sweepZ + scallop);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createCreatureGeometryBank(isMobileEco = false): CreatureGeometryBank {
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };

  const seg = isMobileEco ? 14 : 20;

  // 1. Skulls & Heads
  const humanoidCraniumGeo = track(buildSculptedCranium(0.035, 0.035, seg, seg - 2));
  const beastCraniumGeo = track(buildSculptedCranium(0.085, 0.055, seg, seg - 2));
  const jawGeo = track(buildSculptedJawGeo(seg, Math.max(10, seg - 4)));

  const fangGeo = track(new THREE.ConeGeometry(0.024, 0.13, 8));
  const eyeOrbGeo = track(new THREE.SphereGeometry(0.036, 12, 10));

  const hornCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.14, 0.02),
    new THREE.Vector3(0.14, 0.28, -0.08),
    new THREE.Vector3(0.07, 0.44, -0.16),
    new THREE.Vector3(0.01, 0.56, -0.08),
  ]);
  const curvedHornGeo = track(new THREE.TubeGeometry(hornCurve, 12, 0.048, 7, false));

  const antlerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.14, 0.22, -0.04),
    new THREE.Vector3(0.3, 0.46, 0.06),
    new THREE.Vector3(0.22, 0.68, 0.18),
  ]);
  const elderAntlerGeo = track(new THREE.TubeGeometry(antlerCurve, 10, 0.04, 6, false));

  const earShape = new THREE.Shape();
  earShape.moveTo(0, 0);
  earShape.lineTo(0.16, 0.09);
  earShape.lineTo(0.02, -0.06);
  earShape.closePath();
  const pointedEarGeo = track(
    new THREE.ExtrudeGeometry(earShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.008,
      bevelThickness: 0.008,
    })
  );
  pointedEarGeo.center();

  // 2. Torsos, Ribs, Pelvis & Limbs
  const muscularTorsoGeo = track(buildSculptedTorso(0.24, 0.36, 0.39, 0.18, seg));
  const gauntTorsoGeo = track(buildSculptedTorso(0.16, 0.25, 0.27, 0.08, seg));

  const ribcageGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.02, 0.0),
        new THREE.Vector2(0.17, 0.08),
        new THREE.Vector2(0.26, 0.26),
        new THREE.Vector2(0.28, 0.44),
        new THREE.Vector2(0.23, 0.6),
        new THREE.Vector2(0.12, 0.68),
      ],
      seg
    )
  );
  ribcageGeo.scale(1.08, 1.0, 0.72);

  const pelvisShape = new THREE.Shape();
  pelvisShape.moveTo(-0.22, 0.09);
  pelvisShape.quadraticCurveTo(0, 0.12, 0.22, 0.09);
  pelvisShape.lineTo(0.16, -0.08);
  pelvisShape.quadraticCurveTo(0, -0.14, -0.16, -0.08);
  pelvisShape.closePath();
  const pelvisGeo = track(
    new THREE.ExtrudeGeometry(pelvisShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.025,
      bevelThickness: 0.025,
    })
  );
  pelvisGeo.center();

  const pauldronGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.38, 0.0),
        new THREE.Vector2(0.35, 0.12),
        new THREE.Vector2(0.26, 0.24),
        new THREE.Vector2(0.12, 0.32),
        new THREE.Vector2(0.0, 0.35),
      ],
      16
    )
  );

  // Sculpted anatomical upper & lower creature limbs (muscle bellies & joint taper)
  const limbUpperGeo = track(buildSculptedCreatureLimbGeo('upper', Math.max(12, seg)));
  const limbForearmGeo = track(buildSculptedCreatureLimbGeo('forearm', Math.max(12, seg)));
  const jointBridgeGeo = track(new THREE.SphereGeometry(0.068, 12, 10));
  jointBridgeGeo.scale(1.04, 1.0, 0.96);
  const clawedHandGeo = track(buildClawedHandGeo());

  const tatteredRobeGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.46, 0.0),
        new THREE.Vector2(0.4, 0.28),
        new THREE.Vector2(0.32, 0.62),
        new THREE.Vector2(0.24, 0.92),
        new THREE.Vector2(0.16, 1.05),
      ],
      seg
    )
  );

  const hoodedCowlGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.34, -0.2),
        new THREE.Vector2(0.3, 0.02),
        new THREE.Vector2(0.26, 0.18),
        new THREE.Vector2(0.14, 0.32),
        new THREE.Vector2(0.02, 0.42),
      ],
      16
    )
  );

  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.28, 0);
  capeShape.lineTo(0.28, 0);
  capeShape.quadraticCurveTo(0.36, -0.5, 0.44, -0.96);
  capeShape.lineTo(0.18, -0.88);
  capeShape.lineTo(0, -1.02);
  capeShape.lineTo(-0.18, -0.88);
  capeShape.lineTo(-0.44, -0.96);
  capeShape.quadraticCurveTo(-0.36, -0.5, -0.28, 0);
  const capeGeo = track(
    new THREE.ExtrudeGeometry(capeShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012,
    })
  );

  // 3. Shadow Wolf Anatomy
  const wolfTorsoGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.16, 0.14),
        new THREE.Vector2(0.19, 0.36),
        new THREE.Vector2(0.17, 0.62),
        new THREE.Vector2(0.25, 0.88),
        new THREE.Vector2(0.24, 1.08),
        new THREE.Vector2(0.13, 1.24),
        new THREE.Vector2(0.0, 1.28),
      ],
      16
    )
  );
  wolfTorsoGeo.scale(0.84, 1.0, 1.05);
  wolfTorsoGeo.rotateX(Math.PI / 2);
  wolfTorsoGeo.center();

  const wolfHeadGeo = track(buildWolfHeadGeo());
  const wolfJawGeo = track(jawGeo.clone());
  wolfJawGeo.scale(0.68, 0.55, 1.45);
  const wolfLegGeo = track(buildSculptedCreatureLimbGeo('wolf_leg', Math.max(12, seg)));
  const wolfTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.04, -0.22),
    new THREE.Vector3(0, 0.16, -0.44),
    new THREE.Vector3(0, 0.28, -0.6),
  ]);
  const wolfTailGeo = track(new THREE.TubeGeometry(wolfTailCurve, 12, 0.078, 9, false));

  // 4. Giant Spider Anatomy
  const spiderThoraxGeo = track(new THREE.SphereGeometry(0.26, 16, 12));
  spiderThoraxGeo.scale(1.12, 0.68, 1.18);

  const spiderAbdomenGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.18, 0.1),
        new THREE.Vector2(0.36, 0.32),
        new THREE.Vector2(0.41, 0.58),
        new THREE.Vector2(0.33, 0.84),
        new THREE.Vector2(0.16, 1.02),
        new THREE.Vector2(0.0, 1.12),
      ],
      18
    )
  );
  spiderAbdomenGeo.rotateX(-Math.PI / 2);

  const cheliceraCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.04, -0.05, 0.14),
    new THREE.Vector3(-0.02, -0.14, 0.22),
  ]);
  const spiderCheliceraGeo = track(new THREE.TubeGeometry(cheliceraCurve, 10, 0.032, 8, false));
  const spiderLegUpperGeo = track(buildTaperedSpiderLegGeo(true));
  const spiderLegLowerGeo = track(buildTaperedSpiderLegGeo(false));

  // 5. Dragon, Seraph & Colossus Anatomy
  const dragonSkullGeo = track(buildDragonSkullGeo());
  const dragonJawGeo = track(jawGeo.clone());
  dragonJawGeo.scale(0.88, 0.65, 1.78);

  const dragonTorsoGeo = track(buildSculptedBossDragonTorsoGeo(seg));

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.22, 0.14),
    new THREE.Vector3(0, 0.44, 0.2),
    new THREE.Vector3(0, 0.58, 0.34),
  ]);
  const dragonNeckGeo = track(new THREE.TubeGeometry(neckCurve, 14, 0.145, 12, false));

  const dragonTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.06, -0.45),
    new THREE.Vector3(0, 0.04, -0.95),
    new THREE.Vector3(0, 0.18, -1.45),
  ]);
  const dragonTailGeo = track(new THREE.TubeGeometry(dragonTailCurve, 16, 0.095, 10, false));

  const spineShape = new THREE.Shape();
  spineShape.moveTo(-0.04, 0);
  spineShape.lineTo(0.05, 0);
  spineShape.lineTo(0.015, 0.24);
  spineShape.lineTo(-0.04, 0.08);
  spineShape.closePath();
  const dragonSpineGeo = track(
    new THREE.ExtrudeGeometry(spineShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.008,
      bevelThickness: 0.008,
    })
  );
  dragonSpineGeo.center();

  const scalePlateShape = new THREE.Shape();
  scalePlateShape.moveTo(-0.22, 0.08);
  scalePlateShape.lineTo(0.22, 0.08);
  scalePlateShape.lineTo(0.15, -0.1);
  scalePlateShape.lineTo(0, -0.16);
  scalePlateShape.lineTo(-0.15, -0.1);
  scalePlateShape.closePath();
  const dragonScalePlateGeo = track(
    new THREE.ExtrudeGeometry(scalePlateShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.014,
      bevelThickness: 0.014,
    })
  );
  dragonScalePlateGeo.center();

  const dragonWingInnerGeo = track(buildContouredBossWingGeo(0.95, 0.82, 0.24));
  const dragonWingOuterGeo = track(buildContouredBossWingGeo(1.88, 1.08, 0.16));

  // Seraphim layered feathered wing silhouette
  const seraphShape = new THREE.Shape();
  seraphShape.moveTo(0, 0.14);
  seraphShape.quadraticCurveTo(0.65, 0.56, 1.48, 0.44);
  seraphShape.lineTo(1.88, 0.12);
  seraphShape.lineTo(1.62, -0.18);
  seraphShape.lineTo(1.36, -0.42);
  seraphShape.lineTo(1.06, -0.58);
  seraphShape.lineTo(0.76, -0.64);
  seraphShape.lineTo(0.42, -0.58);
  seraphShape.quadraticCurveTo(0.18, -0.34, 0, -0.36);
  seraphShape.closePath();
  const seraphWingGeo = track(
    new THREE.ExtrudeGeometry(seraphShape, {
      depth: 0.03,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012,
    })
  );
  seraphWingGeo.rotateX(-Math.PI / 2);

  const crystalMonolithGeo = track(buildCrystalMonolithGeo());
  const rockBustGeo = track(buildRockBustGeo());
  const tentacleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.24, 0.14, 0.18),
    new THREE.Vector3(0.44, -0.06, 0.34),
    new THREE.Vector3(0.64, 0.22, 0.52),
  ]);
  const eldritchTentacleGeo = track(new THREE.TubeGeometry(tentacleCurve, 12, 0.072, 7, false));

  // 6. Weapons, Shields & Crowns
  const cleaverShape = new THREE.Shape();
  cleaverShape.moveTo(-0.04, 0);
  cleaverShape.lineTo(0.05, 0);
  cleaverShape.lineTo(0.14, 0.32);
  cleaverShape.lineTo(0.18, 0.64);
  cleaverShape.lineTo(0.08, 0.78);
  cleaverShape.lineTo(-0.03, 0.72);
  cleaverShape.lineTo(-0.01, 0.56);
  cleaverShape.lineTo(-0.05, 0.42);
  cleaverShape.lineTo(-0.02, 0.25);
  cleaverShape.closePath();
  const cleaverBladeGeo = track(
    new THREE.ExtrudeGeometry(cleaverShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.012,
      bevelThickness: 0.012,
    })
  );
  cleaverBladeGeo.rotateX(Math.PI / 2);

  const axeShape = new THREE.Shape();
  axeShape.moveTo(0, -0.06);
  axeShape.lineTo(0.14, -0.14);
  axeShape.quadraticCurveTo(0.32, 0.0, 0.24, 0.28);
  axeShape.lineTo(0.06, 0.18);
  axeShape.lineTo(0, 0.08);
  axeShape.closePath();
  const warAxeBladeGeo = track(
    new THREE.ExtrudeGeometry(axeShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.014,
      bevelThickness: 0.014,
    })
  );
  warAxeBladeGeo.center();

  const hamShape = new THREE.Shape();
  hamShape.moveTo(-0.34, -0.16);
  hamShape.lineTo(-0.22, -0.22);
  hamShape.lineTo(0.22, -0.22);
  hamShape.lineTo(0.34, -0.16);
  hamShape.lineTo(0.34, 0.16);
  hamShape.lineTo(0.22, 0.22);
  hamShape.lineTo(-0.22, 0.22);
  hamShape.lineTo(-0.34, 0.16);
  hamShape.closePath();
  const warhammerHeadGeo = track(
    new THREE.ExtrudeGeometry(hamShape, {
      depth: 0.26,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.032,
      bevelThickness: 0.032,
    })
  );
  warhammerHeadGeo.center();

  const swordShape = new THREE.Shape();
  swordShape.moveTo(-0.075, 0);
  swordShape.lineTo(0.075, 0);
  swordShape.lineTo(0.06, 1.05);
  swordShape.lineTo(0, 1.36);
  swordShape.lineTo(-0.06, 1.05);
  swordShape.closePath();
  const greatswordBladeGeo = track(
    new THREE.ExtrudeGeometry(swordShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.016,
      bevelThickness: 0.015,
    })
  );
  greatswordBladeGeo.center();
  greatswordBladeGeo.rotateX(Math.PI / 2);

  const scytheShape = new THREE.Shape();
  scytheShape.moveTo(0, 0);
  scytheShape.quadraticCurveTo(0.45, 0.22, 0.72, -0.34);
  scytheShape.quadraticCurveTo(0.42, 0.02, 0, -0.1);
  scytheShape.closePath();
  const scytheBladeGeo = track(
    new THREE.ExtrudeGeometry(scytheShape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.01,
      bevelThickness: 0.01,
    })
  );

  const dagShape = new THREE.Shape();
  dagShape.moveTo(-0.035, 0);
  dagShape.lineTo(0.042, 0);
  dagShape.lineTo(0.02, 0.22);
  dagShape.lineTo(0.06, 0.38);
  dagShape.lineTo(0.0, 0.68);
  dagShape.lineTo(-0.045, 0.4);
  dagShape.lineTo(-0.018, 0.24);
  dagShape.closePath();
  const serratedDaggerGeo = track(
    new THREE.ExtrudeGeometry(dagShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelSegments: 1,
      steps: 1,
      bevelSize: 0.008,
      bevelThickness: 0.008,
    })
  );
  serratedDaggerGeo.rotateX(Math.PI / 2);

  const spikedClubGeo = track(
    new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.028, 0.0),
        new THREE.Vector2(0.034, 0.34),
        new THREE.Vector2(0.082, 0.56),
        new THREE.Vector2(0.11, 0.76),
        new THREE.Vector2(0.064, 0.9),
        new THREE.Vector2(0.0, 0.94),
      ],
      10
    )
  );
  spikedClubGeo.rotateX(Math.PI / 2);

  const bucklerShape = new THREE.Shape();
  const bPts = 10;
  for (let i = 0; i < bPts; i++) {
    const a = (i * Math.PI * 2) / bPts;
    const rad = i % 2 === 0 ? 0.34 : 0.29;
    if (i === 0) bucklerShape.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else bucklerShape.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  bucklerShape.closePath();
  const spikedBucklerGeo = track(
    new THREE.ExtrudeGeometry(bucklerShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.022,
      bevelThickness: 0.02,
    })
  );
  spikedBucklerGeo.center();

  const crownPts: THREE.Vector2[] = [
    new THREE.Vector2(0.24, 0.0),
    new THREE.Vector2(0.26, 0.09),
    new THREE.Vector2(0.29, 0.19),
    new THREE.Vector2(0.24, 0.19),
    new THREE.Vector2(0.22, 0.0),
  ];
  const jaggedCrownGeo = track(new THREE.LatheGeometry(crownPts, 8));
  const seraphHaloGeo = track(new THREE.TorusGeometry(0.46, 0.036, 8, 24));
  const lanternCageGeo = track(new THREE.TorusGeometry(0.12, 0.022, 6, 12));
  const orbRingGeo = track(new THREE.TorusGeometry(0.5, 0.045, 7, 22));

  return {
    humanoidCraniumGeo,
    beastCraniumGeo,
    jawGeo,
    fangGeo,
    curvedHornGeo,
    elderAntlerGeo,
    pointedEarGeo,
    eyeOrbGeo,
    muscularTorsoGeo,
    gauntTorsoGeo,
    ribcageGeo,
    pelvisGeo,
    pauldronGeo,
    limbUpperGeo,
    limbForearmGeo,
    jointBridgeGeo,
    clawedHandGeo,
    tatteredRobeGeo,
    hoodedCowlGeo,
    capeGeo,
    wolfTorsoGeo,
    wolfHeadGeo,
    wolfJawGeo,
    wolfLegGeo,
    wolfTailGeo,
    spiderThoraxGeo,
    spiderAbdomenGeo,
    spiderCheliceraGeo,
    spiderLegUpperGeo,
    spiderLegLowerGeo,
    dragonSkullGeo,
    dragonJawGeo,
    dragonTorsoGeo,
    dragonNeckGeo,
    dragonTailGeo,
    dragonSpineGeo,
    dragonScalePlateGeo,
    dragonWingInnerGeo,
    dragonWingOuterGeo,
    seraphWingGeo,
    crystalMonolithGeo,
    rockBustGeo,
    eldritchTentacleGeo,
    cleaverBladeGeo,
    warAxeBladeGeo,
    warhammerHeadGeo,
    greatswordBladeGeo,
    scytheBladeGeo,
    serratedDaggerGeo,
    spikedClubGeo,
    spikedBucklerGeo,
    jaggedCrownGeo,
    seraphHaloGeo,
    lanternCageGeo,
    orbRingGeo,
    dispose: () => {
      for (let i = 0; i < geos.length; i++) {
        geos[i].dispose();
      }
      geos.length = 0;
    },
  };
}
