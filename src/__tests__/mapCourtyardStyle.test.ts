import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MAPS } from '../data/maps';
import {
  buildMapCourtyardStyle3D,
  resolveMapCourtyardBudget,
  resolveMapCourtyardPalette,
} from '../game/three/mapCourtyardStyle3d';
import type { ProceduralTexturePack } from '../game/three/materials';

function dummyTexturePack(): ProceduralTexturePack {
  const tex = new THREE.Texture();
  return {
    groundColor: tex,
    groundBump: tex,
    groundRoughness: tex,
    stoneColor: tex,
    stoneBump: tex,
    metalBrushedBump: tex,
    runeSealTexture: tex,
    arcaneRuneCircleTexture: tex,
    smokePuffTexture: tex,
    contactShadowTexture: tex,
    glowSpriteTexture: tex,
    scorchDecalTexture: tex,
    slashGradientTexture: tex,
    waterNormalTexture: tex,
    dispose: () => undefined,
  } as ProceduralTexturePack;
}

describe('DARKORIA — estilo de mapa das prévias aprovadas', () => {
  it('mantém o preset eco leve, instanciado e sem luzes novas', () => {
    const eco = resolveMapCourtyardBudget('mobile_eco', 68.75);
    const balanced = resolveMapCourtyardBudget('balanced', 68.75);
    const high = resolveMapCourtyardBudget('high', 68.75);
    const ecoLargeWorld = resolveMapCourtyardBudget('mobile_eco', 137.5);

    expect(eco.drawCalls).toBe(9);
    expect(balanced.drawCalls).toBe(9);
    expect(high.drawCalls).toBe(9);
    expect(eco.totalInstances).toBeLessThan(380);
    expect(ecoLargeWorld.totalInstances).toBeLessThan(520);
    expect(eco.totalInstances).toBeLessThan(balanced.totalInstances);
    expect(balanced.totalInstances).toBeLessThan(high.totalInstances);
    expect(eco.pavingSlabs).toBeGreaterThan(90);
    expect(eco.mushrooms).toBeGreaterThan(8);
    expect(eco.mushrooms).toBeLessThanOrEqual(14);
    expect(eco.groundPatches).toBeLessThanOrEqual(8);
  });

  it('dá paleta viva e própria para cada bioma, sem apagar a identidade sombria', () => {
    const signatures = new Set<string>();

    for (const map of MAPS) {
      const palette = resolveMapCourtyardPalette(map.id);
      signatures.add(
        [palette.pavingA, palette.pavingB, palette.patchA, palette.mushroom].join('|')
      );

      for (const hex of [palette.patchA, palette.patchB, palette.mushroom, palette.trim]) {
        const hsl = { h: 0, s: 0, l: 0 };
        new THREE.Color(hex).getHSL(hsl, THREE.SRGBColorSpace);
        expect(hsl.s).toBeGreaterThan(0.32);
        expect(hsl.l).toBeGreaterThan(0.18);
        expect(hsl.l).toBeLessThan(0.82);
      }
    }

    expect(signatures.size).toBe(MAPS.length);
  });

  it('monta lajes, bordas/escadas, manchas e props em 9 meshes instanciadas', () => {
    const map = MAPS.find((item) => item.id === 'shadow_forest')!;
    const handle = buildMapCourtyardStyle3D({
      map,
      arenaSize: 68.75,
      quality: 'mobile_eco',
      seed: 12345,
      palette: { accentNum: 0xa855f7, secondaryNum: 0x34d399 },
      textures: dummyTexturePack(),
      obstacles: [
        { x: -12, z: -8, r: 1.6 },
        { x: 14, z: 6, r: 1.4 },
        { x: 8, z: -16, r: 1.8 },
      ],
      castShadows: false,
    });

    const meshes = handle.group.children.filter(
      (child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh
    );
    const names = meshes.map((mesh) => mesh.name);

    expect(handle.drawCalls).toBe(9);
    expect(meshes).toHaveLength(9);
    expect(names).toContain('courtyard_paving_slabs');
    expect(names).toContain('courtyard_borders_stairs_terraces');
    expect(names).toContain('courtyard_vivid_ground_patches');
    expect(names).toContain('courtyard_mushroom_caps');
    expect(names).toContain('courtyard_urns');
    expect(names).toContain('courtyard_fallen_columns');
    expect(names).toContain('courtyard_banner_cloths');
    expect(handle.instanceCount).toBeLessThanOrEqual(handle.budget.totalInstances);
    expect(handle.group.children.some((child) => child instanceof THREE.Light)).toBe(false);

    const stonework = meshes.find((mesh) => mesh.name === 'courtyard_borders_stairs_terraces')!;
    expect(stonework.count).toBeGreaterThan(70);

    // Regressão da foto de 26/12: cogumelo e mancha não podem virar disco
    // gigante no chão. Chapéu pequeno, caule visível, mancha baixa e miúda.
    const caps = meshes.find((mesh) => mesh.name === 'courtyard_mushroom_caps')!;
    const stems = meshes.find((mesh) => mesh.name === 'courtyard_mushroom_stems')!;
    const patches = meshes.find((mesh) => mesh.name === 'courtyard_vivid_ground_patches')!;
    const matrix = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let i = 0; i < caps.count; i++) {
      caps.getMatrixAt(i, matrix);
      matrix.decompose(pos, quat, scale);
      // Diâmetro do chapéu (raio base 0,26) abaixo de 0,5 — bem menor que o herói.
      expect(0.26 * 2 * scale.x).toBeLessThan(0.5);
      // Cogumelo só na faixa da borda (arena 68,75 → metade 34,4).
      expect(Math.max(Math.abs(pos.x), Math.abs(pos.z))).toBeGreaterThan(27);
      stems.getMatrixAt(i, matrix);
      matrix.decompose(pos, quat, scale);
      // Caule com altura visível (base 0,8).
      expect(0.62 * scale.y).toBeGreaterThan(0.25);
    }
    for (let i = 0; i < patches.count; i++) {
      patches.getMatrixAt(i, matrix);
      matrix.decompose(pos, quat, scale);
      expect(scale.x * 2).toBeLessThan(1.0);
      expect(scale.z * 2).toBeLessThan(0.9);
      // Mancha só encostada na borda, nunca tampa no centro.
      expect(Math.max(Math.abs(pos.x), Math.abs(pos.z))).toBeGreaterThan(29);
    }

    handle.dispose();
  });

  it('laje do calçamento nunca vira papel branco em nenhum bioma (foto 26/12)', () => {
    for (const map of MAPS) {
      const handle = buildMapCourtyardStyle3D({
        map,
        arenaSize: 68.75,
        quality: 'mobile_eco',
        seed: 777,
        palette: { accentNum: 0xa855f7, secondaryNum: 0x34d399 },
        textures: dummyTexturePack(),
        obstacles: [],
        castShadows: false,
      });
      const slabs = handle.group.children.find(
        (child): child is THREE.InstancedMesh =>
          child instanceof THREE.InstancedMesh && child.name === 'courtyard_paving_slabs'
      )!;
      expect(slabs.count).toBeGreaterThan(90);
      const color = new THREE.Color();
      const hsl = { h: 0, s: 0, l: 0 };
      for (let i = 0; i < slabs.count; i++) {
        slabs.getColorAt(i, color);
        color.getHSL(hsl, THREE.SRGBColorSpace);
        // Tom médio de pedra: nunca perto do branco, nunca preto.
        expect(hsl.l).toBeLessThan(0.62);
        expect(hsl.l).toBeGreaterThan(0.18);
      }
      handle.dispose();
    }
  });
});
