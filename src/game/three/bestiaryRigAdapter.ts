import * as THREE from 'three';
import type { ExpandedCreatureDef } from '../../data/bestiaryExpansion';

/**
 * Applies realistic dark-fantasy PBR palette, emissive elemental veins, silhouette scaling,
 * and LOD hints to any procedural monster rig so all 25 expanded creatures have unmistakable
 * silhouettes while reusing GPU resources safely on Android.
 */
export function applyBestiaryVisualProfile(
  root: THREE.Object3D,
  def: ExpandedCreatureDef
): void {
  const primary = new THREE.Color(def.primaryColor);
  const secondary = new THREE.Color(def.secondaryColor);
  const emissive = new THREE.Color(def.emissiveColor);

  // Silhouette proportions (non-blocky anatomical differentiation)
  let sx = def.scaleMult;
  let sy = def.scaleMult;
  let sz = def.scaleMult;
  if (def.silhouette === 'colossus') {
    sx *= 1.14;
    sy *= 1.18;
    sz *= 1.1;
  } else if (def.silhouette === 'serpent') {
    sx *= 0.86;
    sy *= 1.12;
    sz *= 1.24;
  } else if (def.silhouette === 'arachnid') {
    sx *= 1.18;
    sy *= 0.88;
    sz *= 1.18;
  } else if (def.silhouette === 'winged') {
    sx *= 1.16;
    sy *= 1.05;
    sz *= 1.02;
  }
  root.scale.set(sx, sy, sz);

  let meshIdx = 0;
  const clonedVariantMats: THREE.Material[] = Array.isArray(root.userData.clonedVariantMats)
    ? (root.userData.clonedVariantMats as THREE.Material[])
    : [];

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    if (mesh.userData?.preserveDetailMaterial) {
      return;
    }

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((m) => {
      if (m instanceof THREE.MeshStandardMaterial && !m.userData?.preserveDetailMaterial) {
        const mat = m.clone();
        const isAccent = meshIdx % 3 === 1;
        mat.color.copy(isAccent ? secondary : primary);
        mat.roughness = def.roughness;
        mat.metalness = def.metalness;
        if (def.isRegionalBoss || def.tier === 'lendario' || isAccent) {
          mat.emissive.copy(emissive);
          mat.emissiveIntensity = def.isRegionalBoss ? 0.52 : def.tier === 'lendario' ? 0.36 : 0.2;
        }
        clonedVariantMats.push(mat);
        return mat;
      }
      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
    meshIdx += 1;
  });

  root.userData.clonedVariantMats = clonedVariantMats;

  if (def.flyingHeight && def.flyingHeight > 0) {
    root.userData.bestiaryFlyingHeight = def.flyingHeight;
  }
  root.userData.bestiaryCreatureId = def.id;
  root.userData.bestiaryTier = def.tier;
  root.userData.bestiaryBehavior = def.behavior;
}
