import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CURRENT_MODELS_3D,
  inspectModelBytes,
  validateModelBytes,
} from '../game/three/modelValidation3d';

function readModel(rel: string): Uint8Array {
  return new Uint8Array(readFileSync(join(process.cwd(), 'public', 'models', rel)));
}

function syntheticGlb(json: unknown): Uint8Array {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const padded = Math.ceil(jsonBytes.length / 4) * 4;
  const out = new Uint8Array(20 + padded);
  const view = new DataView(out.buffer);
  out.set(new TextEncoder().encode('glTF'), 0);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.length, true);
  view.setUint32(12, padded, true);
  out.set(new TextEncoder().encode('JSON'), 16);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length);
  return out;
}

describe('validação 3D — modelos reais atuais', () => {
  it('inspeciona o Kael real: GLB, PBR, animações, sem skinning', () => {
    const insp = inspectModelBytes(readModel('heroes/kael.glb'));
    expect(insp.format).toBe('glb');
    expect(insp.parseError).toBeNull();
    expect(insp.triangles).toBeGreaterThan(10000);
    expect(insp.baseColorTextureCount).toBeGreaterThan(0);
    expect(insp.normalTextureCount).toBeGreaterThan(0);
    expect(insp.animationNames).toContain('idle');
    // Verdade medida: animação por nós rígidos, sem skinning.
    expect(insp.hasSkinning).toBe(false);
  });

  it('reprova herói atual no padrão premium (sem skinning e sem dodge)', () => {
    const v = validateModelBytes(readModel('heroes/kael.glb'), 'hero');
    expect(v.approved).toBe(false);
    expect(v.missingAnimations).toContain('dodge');
    expect(v.failures.join(' ')).toMatch(/skinning/i);
  });

  it('reprova dragão atual no padrão premium (sem roar/skinning)', () => {
    const v = validateModelBytes(readModel('dragons/aetherion.glb'), 'dragon');
    expect(v.approved).toBe(false);
    expect(v.missingAnimations).toContain('roar');
    expect(v.inspection.animationNames).toContain('breath');
  });

  it('catálogo atual tem 26 modelos', () => {
    expect(CURRENT_MODELS_3D).toHaveLength(26);
  });

  it('rejeita HTML de SPA fallback disfarçado de modelo', () => {
    const v = validateModelBytes(new TextEncoder().encode('<!doctype html><html></html>'), 'hero');
    expect(v.approved).toBe(false);
    expect(v.inspection.parseError).toBeTruthy();
  });
});

describe('validação 3D — modelo que cumpre o padrão', () => {
  it('aprova GLB com skinning, PBR e todas as animações de herói', () => {
    const glb = syntheticGlb({
      asset: { version: '2.0' },
      accessors: [{ count: 3000 }, { count: 1000 }],
      meshes: [{ primitives: [{ indices: 0, attributes: { POSITION: 1, NORMAL: 1, TEXCOORD_0: 1, JOINTS_0: 1, WEIGHTS_0: 1 } }] }],
      materials: [{
        name: 'armor',
        normalTexture: { index: 0 },
        pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 0 } },
      }],
      images: [{ bufferView: 0, mimeType: 'image/png' }],
      textures: [{ source: 0 }],
      nodes: ['Hips', 'Spine2', 'Head', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'].map((name) => ({ name })),
      skins: [{ joints: [0, 1, 2] }],
      animations: ['idle', 'walk', 'run', 'attack', 'defend', 'dodge', 'hit', 'death'].map((name) => ({ name })),
    });
    const v = validateModelBytes(glb, 'hero');
    expect(v.failures).toEqual([]);
    expect(v.approved).toBe(true);
    expect(v.score).toBe(100);
  });
});
