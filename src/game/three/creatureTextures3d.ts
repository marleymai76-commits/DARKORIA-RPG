import * as THREE from 'three';
import {
  createCavityAoMapFromHeightCanvas,
  createNormalMapFromHeightCanvas,
} from './pbrMaps';

export interface CreaturePbrPack {
  fleshBump: THREE.CanvasTexture;
  fleshNormal: THREE.CanvasTexture;
  fleshRoughness: THREE.CanvasTexture;
  scaleColor: THREE.CanvasTexture;
  scaleBump: THREE.CanvasTexture;
  scaleNormal: THREE.CanvasTexture;
  scaleAo: THREE.CanvasTexture;
  scaleRoughness: THREE.CanvasTexture;
  chitinBump: THREE.CanvasTexture;
  chitinNormal: THREE.CanvasTexture;
  chitinRoughness: THREE.CanvasTexture;
  boneColor: THREE.CanvasTexture;
  boneBump: THREE.CanvasTexture;
  boneNormal: THREE.CanvasTexture;
  boneRoughness: THREE.CanvasTexture;
  furBump: THREE.CanvasTexture;
  furNormal: THREE.CanvasTexture;
  furRoughness: THREE.CanvasTexture;
  stoneBarkBump: THREE.CanvasTexture;
  stoneBarkNormal: THREE.CanvasTexture;
  stoneBarkRoughness: THREE.CanvasTexture;
  forgedMetalBump: THREE.CanvasTexture;
  forgedMetalNormal: THREE.CanvasTexture;
  forgedMetalRoughness: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  fabricRoughness: THREE.CanvasTexture;
  dispose: () => void;
}

function makeNoiseRng(seedInit: number): () => number {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(4, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for creature PBR texture');
  }
  return [canvas, ctx];
}

export function createCreaturePbrPack(
  anisotropy = 4,
  isMobileEco = false
): CreaturePbrPack {
  const size = isMobileEco ? 128 : 256;
  const created: THREE.CanvasTexture[] = [];
  const track = (tex: THREE.CanvasTexture): THREE.CanvasTexture => {
    created.push(tex);
    return tex;
  };

  // 1. Organic Beast Flesh / Hide (Bump + Roughness)
  const [fleshBCan, fleshBCtx] = createCanvas(size);
  const [fleshRCan, fleshRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(104729);
    fleshBCtx.fillStyle = '#808080';
    fleshBCtx.fillRect(0, 0, size, size);
    fleshRCtx.fillStyle = '#b4b4b4';
    fleshRCtx.fillRect(0, 0, size, size);

    // Muscle striations & dermal folds
    for (let i = 0; i < (isMobileEco ? 90 : 180); i++) {
      const y = rng() * size;
      const x = rng() * size;
      const len = (0.14 + rng() * 0.28) * size;
      const shade = Math.floor(105 + rng() * 55);
      fleshBCtx.strokeStyle = `rgba(${shade},${shade},${shade},0.28)`;
      fleshBCtx.lineWidth = 1 + rng() * 2.2;
      fleshBCtx.beginPath();
      fleshBCtx.moveTo(x, y);
      fleshBCtx.quadraticCurveTo(x + len * 0.5, y + (rng() - 0.5) * 14, x + len, y + (rng() - 0.5) * 8);
      fleshBCtx.stroke();

      const rVal = Math.floor(145 + rng() * 75);
      fleshRCtx.strokeStyle = `rgba(${rVal},${rVal},${rVal},0.25)`;
      fleshRCtx.lineWidth = 1.5;
      fleshRCtx.beginPath();
      fleshRCtx.moveTo(x, y);
      fleshRCtx.lineTo(x + len, y);
      fleshRCtx.stroke();
    }

    // Fine organic pores & scar flecks
    for (let i = 0; i < (isMobileEco ? 220 : 520); i++) {
      const px = rng() * size;
      const py = rng() * size;
      const rad = 0.8 + rng() * 2.4;
      const dark = rng() > 0.45;
      fleshBCtx.fillStyle = dark ? 'rgba(65,65,65,0.34)' : 'rgba(195,195,195,0.22)';
      fleshBCtx.beginPath();
      fleshBCtx.arc(px, py, rad, 0, Math.PI * 2);
      fleshBCtx.fill();

      fleshRCtx.fillStyle = dark ? 'rgba(215,215,215,0.26)' : 'rgba(120,120,120,0.22)';
      fleshRCtx.beginPath();
      fleshRCtx.arc(px, py, rad * 1.2, 0, Math.PI * 2);
      fleshRCtx.fill();
    }
  }

  // 2. Overlapping Reptilian / Draconic Scales (Color + Bump + Roughness)
  const [scCCan, scCCtx] = createCanvas(size);
  const [scBCan, scBCtx] = createCanvas(size);
  const [scRCan, scRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(22993);
    scCCtx.fillStyle = '#c8c8c8';
    scCCtx.fillRect(0, 0, size, size);
    scBCtx.fillStyle = '#505050';
    scBCtx.fillRect(0, 0, size, size);
    scRCtx.fillStyle = '#929292';
    scRCtx.fillRect(0, 0, size, size);

    const rows = isMobileEco ? 10 : 14;
    const cols = isMobileEco ? 10 : 14;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let r = -1; r <= rows; r++) {
      const offsetX = (r % 2) * cellW * 0.5;
      for (let c = -1; c <= cols; c++) {
        const cx = c * cellW + offsetX + (rng() - 0.5) * 2;
        const cy = r * cellH + (rng() - 0.5) * 2;
        const radX = cellW * 0.58;
        const radY = cellH * 0.68;

        // Color subtle variation (neutral grayscale so tinting by primaryColor works cleanly)
        const cLum = Math.floor(178 + rng() * 62);
        const gradC = scCCtx.createRadialGradient(cx, cy - radY * 0.18, radX * 0.1, cx, cy, radY);
        gradC.addColorStop(0, `rgb(${cLum},${cLum},${cLum})`);
        gradC.addColorStop(0.76, `rgb(${cLum - 38},${cLum - 38},${cLum - 38})`);
        gradC.addColorStop(1, 'rgb(74,74,74)');
        scCCtx.fillStyle = gradC;
        scCCtx.beginPath();
        scCCtx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
        scCCtx.fill();

        // Bump crest
        const gradB = scBCtx.createRadialGradient(cx, cy - radY * 0.16, radX * 0.08, cx, cy, radY);
        gradB.addColorStop(0, '#f0f0f0');
        gradB.addColorStop(0.7, '#a8a8a8');
        gradB.addColorStop(1, '#262626');
        scBCtx.fillStyle = gradB;
        scBCtx.beginPath();
        scBCtx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
        scBCtx.fill();

        // Roughness (glossy ridges, matte grooves)
        const gradR = scRCtx.createRadialGradient(cx, cy, radX * 0.1, cx, cy, radY);
        gradR.addColorStop(0, '#5a5a5a');
        gradR.addColorStop(0.8, '#8a8a8a');
        gradR.addColorStop(1, '#dcdcdc');
        scRCtx.fillStyle = gradR;
        scRCtx.beginPath();
        scRCtx.ellipse(cx, cy, radX, radY, 0, 0, Math.PI * 2);
        scRCtx.fill();
      }
    }
  }

  // 3. Chitin / Abyssal Carapace (Bump + Roughness)
  const [chBCan, chBCtx] = createCanvas(size);
  const [chRCan, chRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(33181);
    chBCtx.fillStyle = '#787878';
    chBCtx.fillRect(0, 0, size, size);
    chRCtx.fillStyle = '#525252';
    chRCtx.fillRect(0, 0, size, size);

    const bands = isMobileEco ? 8 : 12;
    const bandH = size / bands;
    for (let b = 0; b < bands; b++) {
      const y = b * bandH;
      const g = chBCtx.createLinearGradient(0, y, 0, y + bandH);
      g.addColorStop(0, '#363636');
      g.addColorStop(0.25, '#dcdcdc');
      g.addColorStop(0.85, '#969696');
      g.addColorStop(1, '#2c2c2c');
      chBCtx.fillStyle = g;
      chBCtx.fillRect(0, y, size, bandH);

      const rg = chRCtx.createLinearGradient(0, y, 0, y + bandH);
      rg.addColorStop(0, '#b5b5b5');
      rg.addColorStop(0.4, '#444444');
      rg.addColorStop(1, '#9e9e9e');
      chRCtx.fillStyle = rg;
      chRCtx.fillRect(0, y, size, bandH);
    }

    for (let i = 0; i < (isMobileEco ? 100 : 220); i++) {
      const x = rng() * size;
      const y = rng() * size;
      chBCtx.strokeStyle = 'rgba(220,220,220,0.22)';
      chBCtx.lineWidth = 1;
      chBCtx.beginPath();
      chBCtx.moveTo(x, y);
      chBCtx.lineTo(x + (rng() - 0.5) * 20, y + 6 + rng() * 14);
      chBCtx.stroke();
    }
  }

  // 4. Aged Pitted Bone (Color + Bump + Roughness)
  const [bnCCan, bnCCtx] = createCanvas(size);
  const [bnBCan, bnBCtx] = createCanvas(size);
  const [bnRCan, bnRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(77419);
    bnCCtx.fillStyle = '#e2dac6';
    bnCCtx.fillRect(0, 0, size, size);
    bnBCtx.fillStyle = '#909090';
    bnBCtx.fillRect(0, 0, size, size);
    bnRCtx.fillStyle = '#b8b8b8';
    bnRCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < (isMobileEco ? 140 : 320); i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 1 + rng() * 4;
      const h = 4 + rng() * 16;
      bnCCtx.fillStyle = rng() > 0.5 ? 'rgba(130,115,92,0.24)' : 'rgba(248,244,232,0.28)';
      bnCCtx.fillRect(x, y, w, h);
      bnBCtx.fillStyle = rng() > 0.5 ? 'rgba(72,72,72,0.32)' : 'rgba(210,210,210,0.24)';
      bnBCtx.fillRect(x, y, w, h);
    }

    // Hairline bone fractures
    for (let i = 0; i < (isMobileEco ? 18 : 36); i++) {
      let cx = rng() * size;
      let cy = rng() * size;
      bnCCtx.strokeStyle = 'rgba(84,72,56,0.45)';
      bnCCtx.lineWidth = 1;
      bnBCtx.strokeStyle = 'rgba(35,35,35,0.6)';
      bnBCtx.lineWidth = 1.2;
      bnCCtx.beginPath();
      bnBCtx.beginPath();
      bnCCtx.moveTo(cx, cy);
      bnBCtx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (rng() - 0.5) * 18;
        cy += 6 + rng() * 14;
        bnCCtx.lineTo(cx, cy);
        bnBCtx.lineTo(cx, cy);
      }
      bnCCtx.stroke();
      bnBCtx.stroke();
    }
    bnRCtx.fillStyle = 'rgba(185,185,185,0.45)';
    bnRCtx.fillRect(0, 0, size, size);
  }

  // 5. Coarse Wolf / Beast Fur Pelt (Bump + Roughness)
  const [frBCan, frBCtx] = createCanvas(size);
  const [frRCan, frRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(91243);
    frBCtx.fillStyle = '#5c5c5c';
    frBCtx.fillRect(0, 0, size, size);
    frRCtx.fillStyle = '#cfcfcf';
    frRCtx.fillRect(0, 0, size, size);

    const strands = isMobileEco ? 480 : 1200;
    for (let i = 0; i < strands; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const len = 8 + rng() * 20;
      const angle = (rng() - 0.5) * 0.35 + Math.PI * 0.5;
      const lum = Math.floor(110 + rng() * 125);
      frBCtx.strokeStyle = `rgba(${lum},${lum},${lum},0.48)`;
      frBCtx.lineWidth = 1 + rng() * 1.4;
      frBCtx.beginPath();
      frBCtx.moveTo(x, y);
      frBCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      frBCtx.stroke();

      const rLum = Math.floor(165 + rng() * 70);
      frRCtx.strokeStyle = `rgba(${rLum},${rLum},${rLum},0.35)`;
      frRCtx.lineWidth = 1.4;
      frRCtx.beginPath();
      frRCtx.moveTo(x, y);
      frRCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      frRCtx.stroke();
    }
  }

  // 6. Craggy Stone / Elder Bark / Obsidian Colossus (Bump + Roughness)
  const [sbBCan, sbBCtx] = createCanvas(size);
  const [sbRCan, sbRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(55317);
    sbBCtx.fillStyle = '#707070';
    sbBCtx.fillRect(0, 0, size, size);
    sbRCtx.fillStyle = '#bababa';
    sbRCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < (isMobileEco ? 90 : 200); i++) {
      const x = rng() * size;
      const y = rng() * size;
      const w = 4 + rng() * 26;
      const h = 10 + rng() * 44;
      const shade = Math.floor(65 + rng() * 130);
      sbBCtx.fillStyle = `rgba(${shade},${shade},${shade},0.34)`;
      sbBCtx.fillRect(x, y, w, h);

      const rShade = Math.floor(125 + rng() * 105);
      sbRCtx.fillStyle = `rgba(${rShade},${rShade},${rShade},0.28)`;
      sbRCtx.fillRect(x, y, w, h);
    }

    // Deep vertical & diagonal fissures
    for (let i = 0; i < (isMobileEco ? 36 : 75); i++) {
      let x = rng() * size;
      let y = rng() * size;
      sbBCtx.strokeStyle = 'rgba(28,28,28,0.65)';
      sbBCtx.lineWidth = 1.2 + rng() * 2;
      sbBCtx.beginPath();
      sbBCtx.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rng() - 0.5) * 16;
        y += 8 + rng() * 18;
        sbBCtx.lineTo(x, y);
      }
      sbBCtx.stroke();
    }
  }

  // 7. Battle-Scarred Forged Metal (Bump + Roughness)
  const [fmBCan, fmBCtx] = createCanvas(size);
  const [fmRCan, fmRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(64811);
    fmBCtx.fillStyle = '#848484';
    fmBCtx.fillRect(0, 0, size, size);
    fmRCtx.fillStyle = '#727272';
    fmRCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < (isMobileEco ? 130 : 280); i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 3 + rng() * 10;
      const g = fmBCtx.createRadialGradient(x, y, 1, x, y, rad);
      g.addColorStop(0, 'rgba(60,60,60,0.35)');
      g.addColorStop(1, 'rgba(145,145,145,0)');
      fmBCtx.fillStyle = g;
      fmBCtx.beginPath();
      fmBCtx.arc(x, y, rad, 0, Math.PI * 2);
      fmBCtx.fill();
    }

    // Sharp sword scratches
    for (let i = 0; i < (isMobileEco ? 45 : 95); i++) {
      const x = rng() * size;
      const y = rng() * size;
      const dx = (rng() - 0.5) * 34;
      const dy = (rng() - 0.5) * 34;
      fmBCtx.strokeStyle = 'rgba(220,220,220,0.42)';
      fmBCtx.lineWidth = 0.9;
      fmBCtx.beginPath();
      fmBCtx.moveTo(x, y);
      fmBCtx.lineTo(x + dx, y + dy);
      fmBCtx.stroke();

      fmRCtx.strokeStyle = 'rgba(42,42,42,0.45)';
      fmRCtx.lineWidth = 1.2;
      fmRCtx.beginPath();
      fmRCtx.moveTo(x, y);
      fmRCtx.lineTo(x + dx, y + dy);
      fmRCtx.stroke();
    }
  }

  // 8. Woven Tattered Cloth / Leather (Bump + Roughness)
  const [fbBCan, fbBCtx] = createCanvas(size);
  const [fbRCan, fbRCtx] = createCanvas(size);
  {
    const rng = makeNoiseRng(88177);
    fbBCtx.fillStyle = '#7e7e7e';
    fbBCtx.fillRect(0, 0, size, size);
    fbRCtx.fillStyle = '#d4d4d4';
    fbRCtx.fillRect(0, 0, size, size);

    const step = isMobileEco ? 4 : 6;
    for (let y = 0; y < size; y += step) {
      fbBCtx.fillStyle = y % (step * 2) === 0 ? 'rgba(200,200,200,0.16)' : 'rgba(65,65,65,0.16)';
      fbBCtx.fillRect(0, y, size, 1.5);
    }
    for (let x = 0; x < size; x += step) {
      fbBCtx.fillStyle = x % (step * 2) === 0 ? 'rgba(190,190,190,0.16)' : 'rgba(60,60,60,0.16)';
      fbBCtx.fillRect(x, 0, 1.5, size);
    }
    for (let i = 0; i < (isMobileEco ? 80 : 180); i++) {
      const rx = rng() * size;
      const ry = rng() * size;
      fbRCtx.fillStyle = rng() > 0.5 ? 'rgba(175,175,175,0.22)' : 'rgba(235,235,235,0.22)';
      fbRCtx.fillRect(rx, ry, 6 + rng() * 14, 6 + rng() * 14);
    }
  }

  return {
    fleshBump: track(finalizeTexture(fleshBCan, false, anisotropy, 2, 2)),
    fleshNormal: track(createNormalMapFromHeightCanvas(fleshBCan, 2.1, anisotropy, 2, 2)),
    fleshRoughness: track(finalizeTexture(fleshRCan, false, anisotropy, 2, 2)),
    scaleColor: track(finalizeTexture(scCCan, true, anisotropy, 2, 2)),
    scaleBump: track(finalizeTexture(scBCan, false, anisotropy, 2, 2)),
    scaleNormal: track(createNormalMapFromHeightCanvas(scBCan, 2.8, anisotropy, 2, 2)),
    scaleAo: track(createCavityAoMapFromHeightCanvas(scBCan, 0.58, anisotropy, 2, 2)),
    scaleRoughness: track(finalizeTexture(scRCan, false, anisotropy, 2, 2)),
    chitinBump: track(finalizeTexture(chBCan, false, anisotropy, 2, 2)),
    chitinNormal: track(createNormalMapFromHeightCanvas(chBCan, 2.4, anisotropy, 2, 2)),
    chitinRoughness: track(finalizeTexture(chRCan, false, anisotropy, 2, 2)),
    boneColor: track(finalizeTexture(bnCCan, true, anisotropy, 1, 1)),
    boneBump: track(finalizeTexture(bnBCan, false, anisotropy, 1, 1)),
    boneNormal: track(createNormalMapFromHeightCanvas(bnBCan, 2.1, anisotropy, 1, 1)),
    boneRoughness: track(finalizeTexture(bnRCan, false, anisotropy, 1, 1)),
    furBump: track(finalizeTexture(frBCan, false, anisotropy, 2, 2)),
    furNormal: track(createNormalMapFromHeightCanvas(frBCan, 2.3, anisotropy, 2, 2)),
    furRoughness: track(finalizeTexture(frRCan, false, anisotropy, 2, 2)),
    stoneBarkBump: track(finalizeTexture(sbBCan, false, anisotropy, 2, 2)),
    stoneBarkNormal: track(createNormalMapFromHeightCanvas(sbBCan, 2.6, anisotropy, 2, 2)),
    stoneBarkRoughness: track(finalizeTexture(sbRCan, false, anisotropy, 2, 2)),
    forgedMetalBump: track(finalizeTexture(fmBCan, false, anisotropy, 2, 2)),
    forgedMetalNormal: track(createNormalMapFromHeightCanvas(fmBCan, 2.2, anisotropy, 2, 2)),
    forgedMetalRoughness: track(finalizeTexture(fmRCan, false, anisotropy, 2, 2)),
    fabricBump: track(finalizeTexture(fbBCan, false, anisotropy, 2, 2)),
    fabricNormal: track(createNormalMapFromHeightCanvas(fbBCan, 1.9, anisotropy, 2, 2)),
    fabricRoughness: track(finalizeTexture(fbRCan, false, anisotropy, 2, 2)),
    dispose: () => {
      for (let i = 0; i < created.length; i++) {
        created[i].dispose();
      }
      created.length = 0;
    },
  };
}
