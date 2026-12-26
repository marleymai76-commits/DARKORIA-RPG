import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildPortalGate3D, PORTAL_GATE_LABEL_Y } from '../game/three/portalGate3d';

// O vórtice usa textura procedural via canvas; no Node, mock mínimo
// (mesmo padrão de npcPersonBody.test.ts).
beforeAll(() => {
  if (typeof document !== 'undefined') return;
  const noop = () => undefined;
  const ctxProxy = new Proxy(
    {
      fillStyle: '#000000',
      strokeStyle: '#000000',
      lineWidth: 1,
      lineCap: 'round',
      createRadialGradient: () => ({ addColorStop: noop }),
      createLinearGradient: () => ({ addColorStop: noop }),
    } as Record<string, unknown>,
    {
      get(target, prop) {
        if (prop in target) return target[prop as string];
        return noop;
      },
    }
  );
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) =>
      tag === 'canvas' ? { width: 256, height: 256, getContext: () => ctxProxy } : {},
  };
});

function buildGate(eco: boolean) {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const built = buildPortalGate3D({
    color: new THREE.Color('#38bdf8'),
    eco,
    castShadows: !eco,
    regGeo: (g) => {
      geos.push(g);
      return g;
    },
    regMat: (m) => {
      mats.push(m);
      return m;
    },
    regTex: (t) => {
      texs.push(t);
      return t;
    },
  });
  return { ...built, geos, mats, texs };
}

function names(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverse((obj) => {
    if (obj.name) out.push(obj.name);
  });
  return out;
}

describe('DARKORIA — Portal de travessia modernizado', () => {
  it('arco de pedra com runas, vórtice, partículas e degraus (sem disco escuro nem seta)', () => {
    const full = buildGate(false);
    const found = names(full.group);
    for (const expected of [
      'portal_step_1',
      'portal_step_2',
      'portal_step_3',
      'portal_floor_ring',
      'portal_pillar',
      'portal_pillar_crystal',
      'portal_arch',
      'portal_arch_trim',
      'portal_keystone',
      'portal_keystone_gem',
      'portal_arch_runes',
      'portal_vortex',
      'portal_vortex_inner',
      'portal_vortex_ring',
      'portal_particles',
    ]) {
      expect(found).toContain(expected);
    }
    // Runas instanciadas na frente e atrás do arco.
    const runes = full.group.getObjectByName('portal_arch_runes') as THREE.InstancedMesh;
    expect(runes.count).toBe(18);
    // Vórtice no meio do arco, acima da cabeça do jogador; nome acima dele.
    expect(full.vortex.position.y).toBeGreaterThan(2);
    expect(PORTAL_GATE_LABEL_Y).toBeGreaterThan(6);
    expect(full.particleCount).toBe(72);
    expect(full.crystals.length).toBe(3);
  });

  it('preset eco mais leve: menos partículas e runas, sem segundo disco', () => {
    const full = buildGate(false);
    const eco = buildGate(true);
    expect(eco.vortexInner).toBeNull();
    expect(names(eco.group)).not.toContain('portal_vortex_inner');
    expect(names(eco.group)).toContain('portal_arch');
    expect(names(eco.group)).toContain('portal_vortex');
    const ecoRunes = eco.group.getObjectByName('portal_arch_runes') as THREE.InstancedMesh;
    expect(ecoRunes.count).toBe(5);
    expect(eco.particleCount).toBeLessThan(full.particleCount);
  });
});
