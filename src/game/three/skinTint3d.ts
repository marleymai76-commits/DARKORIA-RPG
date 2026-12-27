import * as THREE from 'three';

/**
 * Tingimento de skin no modelo 3D (batalha e mundo aberto).
 *
 * A skin muda só cor/brilho dos materiais de armadura, tecido, metal e
 * escamas. Pele/rosto (tons quentes de pele) e olhos (quase preto) são
 * poupados, para o personagem continuar sendo ele mesmo. Geometria,
 * tamanho e animações não são tocados — e poder, nunca.
 *
 * Custo no celular fraco: roda uma vez na criação do modelo (clone dos
 * materiais do herói/dragão), zero custo por quadro.
 */

export interface SkinTintColors {
  primaryColor: string;
  accentColor: string;
}

/** Tom de pele: quente, vermelho > verde > azul, nem escuro nem estourado. */
function isSkinTone(color: THREE.Color): boolean {
  const { r, g, b } = color;
  return r > 0.32 && r < 0.98 && r > g && g > b && r - b > 0.08 && r - b < 0.55;
}

function isNearBlack(color: THREE.Color): boolean {
  return color.r < 0.045 && color.g < 0.045 && color.b < 0.045;
}

function isNearWhite(color: THREE.Color): boolean {
  return color.r > 0.92 && color.g > 0.92 && color.b > 0.92;
}

type TintableMaterial = THREE.Material & {
  color?: THREE.Color;
  emissive?: THREE.Color;
  emissiveIntensity?: number;
  metalness?: number;
};

/**
 * Aplica o tingimento da skin a todos os materiais visíveis da raiz.
 * Retorna quantos materiais foram tingidos (útil para teste/diagnóstico).
 */
export function applySkinTintToModel(
  root: THREE.Object3D,
  tint: SkinTintColors | null | undefined,
  options?: { strength?: number }
): number {
  if (!tint) return 0;
  const strength = Math.max(0, Math.min(1, options?.strength ?? 0.55));
  const primary = new THREE.Color(tint.primaryColor);
  const accent = new THREE.Color(tint.accentColor);
  // Clones por material original: não polui material compartilhado em
  // cache (GLB/procedural) nem tinge outros personagens.
  const clones = new Map<THREE.Material, THREE.Material>();
  let tinted = 0;

  const tintMaterial = (material: THREE.Material): THREE.Material => {
    const existing = clones.get(material);
    if (existing) return existing;
    const mat = material as TintableMaterial;
    if (material.userData?.darkoriaSkinTint) {
      clones.set(material, material);
      return material;
    }
    if (!mat.color || isSkinTone(mat.color) || isNearBlack(mat.color)) {
      clones.set(material, material);
      return material;
    }
    const clone = material.clone() as TintableMaterial;
    const original = mat.color.clone();
    // Preserva a luminosidade original (sombra/luz da arte 3D) e puxa
    // o matiz para a cor da skin: armadura escura continua escura,
    // detalhe claro continua claro — só muda a cor.
    const luminance = 0.2126 * original.r + 0.7152 * original.g + 0.0722 * original.b;
    const target = primary.clone();
    const targetLum =
      0.2126 * target.r + 0.7152 * target.g + 0.0722 * target.b || 0.001;
    const scale = Math.max(0.35, Math.min(2.4, luminance / targetLum));
    target.multiplyScalar(scale);
    clone.color!.copy(original).lerp(target, strength);
    // Brilho do detalhe: só onde já havia emissivo ou metal, para não
    // transformar o corpo inteiro numa lâmpada.
    if (clone.emissive) {
      const hadGlow = (clone.emissiveIntensity ?? 0) > 0.02;
      const isMetal = (clone.metalness ?? 0) > 0.45;
      if (hadGlow || isMetal) {
        clone.emissive.lerp(accent, hadGlow ? 0.65 : 0.3);
        clone.emissiveIntensity = Math.max(
          clone.emissiveIntensity ?? 0,
          hadGlow ? 0.55 : 0.16
        );
      }
    }
    if (isNearWhite(original)) {
      // Detalhe branco (osso, dente, prata clara) ganha só um toque.
      clone.color!.copy(original).lerp(accent, 0.22);
    }
    clone.userData = { ...clone.userData, darkoriaSkinTint: true };
    clones.set(material, clone);
    tinted += 1;
    return clone;
  };

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) => tintMaterial(m));
    } else {
      mesh.material = tintMaterial(mesh.material);
    }
  });
  return tinted;
}
