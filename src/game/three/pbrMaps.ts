import * as THREE from 'three';

/**
 * Synthesizes a tangent-space normal map (OpenGL +Y up, NoColorSpace) from any
 * grayscale procedural height/bump canvas using a tileable 3x3 Sobel filter.
 */
export function createNormalMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
  anisotropy = 4,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = Math.max(2, heightCanvas.width || 128);
  const h = Math.max(2, heightCanvas.height || 128);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  const srcCtx = heightCanvas.getContext('2d');

  if (outCtx && srcCtx) {
    try {
      const srcImg = srcCtx.getImageData(0, 0, w, h);
      const outImg = outCtx.createImageData(w, h);
      const src = srcImg.data;
      const dst = outImg.data;

      const sampleHeight = (x: number, y: number): number => {
        const wx = ((x % w) + w) % w;
        const wy = ((y % h) + h) % h;
        const idx = (wy * w + wx) * 4;
        return src[idx] / 255;
      };

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const tl = sampleHeight(x - 1, y - 1);
          const t = sampleHeight(x, y - 1);
          const tr = sampleHeight(x + 1, y - 1);
          const l = sampleHeight(x - 1, y);
          const r = sampleHeight(x + 1, y);
          const bl = sampleHeight(x - 1, y + 1);
          const b = sampleHeight(x, y + 1);
          const br = sampleHeight(x + 1, y + 1);

          const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
          // OpenGL tangent space (+Y upward)
          const dy = (tl + 2 * t + tr - (bl + 2 * b + br)) * strength;
          const dz = 1.0;

          const invLen = 1 / Math.hypot(dx, dy, dz);
          const nx = -dx * invLen;
          const ny = dy * invLen;
          const nz = dz * invLen;

          const idx = (y * w + x) * 4;
          dst[idx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
          dst[idx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
          dst[idx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
          dst[idx + 3] = 255;
        }
      }
      outCtx.putImageData(outImg, 0, 0);
    } catch {
      outCtx.fillStyle = 'rgb(128,128,255)';
      outCtx.fillRect(0, 0, w, h);
    }
  } else if (outCtx) {
    outCtx.fillStyle = 'rgb(128,128,255)';
    outCtx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(4, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Derives a cavity ambient-occlusion texture (NoColorSpace, channel 0) from a
 * grayscale bump/height canvas to darken crevices and scale seams realistically.
 */
export function createCavityAoMapFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 0.65,
  anisotropy = 4,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = Math.max(2, heightCanvas.width || 128);
  const h = Math.max(2, heightCanvas.height || 128);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d');
  const srcCtx = heightCanvas.getContext('2d');

  if (outCtx && srcCtx) {
    try {
      const srcImg = srcCtx.getImageData(0, 0, w, h);
      const outImg = outCtx.createImageData(w, h);
      const src = srcImg.data;
      const dst = outImg.data;
      for (let i = 0; i < src.length; i += 4) {
        const hNorm = src[i] / 255;
        const ao = Math.max(0.28, Math.min(1, 1 - (1 - hNorm) * strength));
        const val = Math.round(ao * 255);
        dst[i] = val;
        dst[i + 1] = val;
        dst[i + 2] = val;
        dst[i + 3] = 255;
      }
      outCtx.putImageData(outImg, 0, 0);
    } catch {
      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, w, h);
    }
  } else if (outCtx) {
    outCtx.fillStyle = '#ffffff';
    outCtx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, Math.min(4, anisotropy));
  tex.channel = 0;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a Tangent-Space Normal Texture directly from an existing bump CanvasTexture
 * if its underlying image is an HTMLCanvasElement.
 */
export function synthesizeNormalFromTexture(
  bumpTex: THREE.CanvasTexture,
  strength = 2.2
): THREE.CanvasTexture {
  const img = bumpTex.image as HTMLCanvasElement | undefined;
  if (img && typeof img.getContext === 'function') {
    const tex = createNormalMapFromHeightCanvas(
      img,
      strength,
      bumpTex.anisotropy || 2,
      bumpTex.repeat.x || 1,
      bumpTex.repeat.y || 1
    );
    tex.wrapS = bumpTex.wrapS;
    tex.wrapT = bumpTex.wrapT;
    return tex;
  }
  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 4;
  fallbackCanvas.height = 4;
  const ctx = fallbackCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgb(128,128,255)';
    ctx.fillRect(0, 0, 4, 4);
  }
  const tex = new THREE.CanvasTexture(fallbackCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function synthesizeAoFromTexture(
  bumpTex: THREE.CanvasTexture,
  strength = 0.55
): THREE.CanvasTexture {
  const img = bumpTex.image as HTMLCanvasElement | undefined;
  if (img && typeof img.getContext === 'function') {
    const tex = createCavityAoMapFromHeightCanvas(
      img,
      strength,
      bumpTex.anisotropy || 2,
      bumpTex.repeat.x || 1,
      bumpTex.repeat.y || 1
    );
    tex.wrapS = bumpTex.wrapS;
    tex.wrapT = bumpTex.wrapT;
    return tex;
  }
  const fallbackCanvas = document.createElement('canvas');
  fallbackCanvas.width = 4;
  fallbackCanvas.height = 4;
  const ctx = fallbackCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 4, 4);
  }
  const tex = new THREE.CanvasTexture(fallbackCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.channel = 0;
  tex.needsUpdate = true;
  return tex;
}
