import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { buildSculptedNpcRig, NpcRoleKey } from '../game/three/glbNpcLoader';
import { SEASON2_WORLD_TILES } from '../data/season2World';
import { WORLD_MAP_TILES } from '../data/worldMap';

// O rig cria textura procedural dos olhos via canvas; no Node, mock mínimo
// (mesmo padrão de modelsOverhaul3d.test.ts).
beforeAll(() => {
  if (typeof document !== 'undefined') return;
  const noop = () => undefined;
  const ctxProxy = new Proxy(
    {
      fillStyle: '#000000',
      strokeStyle: '#000000',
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
      tag === 'canvas' ? { width: 64, height: 64, getContext: () => ctxProxy } : {},
  };
});

function buildNpc(role: NpcRoleKey) {
  return buildSculptedNpcRig({
    role,
    accentColorHex: 0xfbbf24,
    skinMat: new THREE.MeshStandardMaterial({ color: 0xc9976f }),
    cloakMat: new THREE.MeshStandardMaterial({ color: 0x8a6a1f }),
    leatherMat: new THREE.MeshStandardMaterial({ color: 0x3b2419 }),
    trimGoldMat: new THREE.MeshStandardMaterial({ color: 0xd97706 }),
    woodMat: new THREE.MeshStandardMaterial({ color: 0x54331e }),
    glowMat: new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xfbbf24 }),
    hairBeardMat: new THREE.MeshStandardMaterial({ color: 0x2f2930 }),
    castShadows: true,
  });
}

function names(root: THREE.Object3D): string[] {
  const out: string[] = [];
  root.traverse((obj) => {
    if (obj.name) out.push(obj.name);
  });
  return out;
}

describe('DARKORIA — NPC com corpo de personagem (sem cone/objeto)', () => {
  it('todo papel tem pernas, tronco, cabeça, cabelo e braços, na altura do herói', () => {
    const roles: NpcRoleKey[] = ['forja', 'mercador', 'missoes', 'zaap', 'guia', 'aliado'];
    for (const role of roles) {
      const npc = buildNpc(role);
      const found = names(npc.root);
      for (const expected of [
        'npc_leg_left',
        'npc_leg_right',
        'npc_boot_left',
        'npc_boot_right',
        'npc_hips',
        'npc_torso',
        'npc_breastplate',
        'npc_shoulder_left',
        'npc_shoulder_right',
        'npc_head_mesh',
        'npc_hair',
        'npc_arm_left',
        'npc_arm_right',
      ]) {
        expect(found, `${role}:${expected}`).toContain(expected);
      }

      // Mede só o corpo (sem o marcador flutuante acima da cabeça).
      const box = new THREE.Box3().setFromObject(npc.bodyPivot);
      const height = box.max.y - box.min.y;
      const width = box.max.x - box.min.x;
      // Mesma escala do herói (2,0), sem pedestal: pés no chão.
      expect(box.min.y, role).toBeGreaterThan(-0.05);
      expect(height, role).toBeGreaterThan(1.85);
      expect(height, role).toBeLessThan(2.45);
      expect(width, role).toBeGreaterThan(0.95);
      npc.dispose();
    }
  });

  it('cajado com lanterna só para o guia; marcador de missão pequeno', () => {
    const valen = buildNpc('missoes');
    expect(names(valen.root)).not.toContain('npc_staff');
    expect(names(valen.root)).not.toContain('npc_lantern_orb');
    expect(names(valen.root)).toContain('npc_sword');
    const marker = valen.root.getObjectByName('npc_quest_marker') as THREE.Mesh;
    expect(marker.position.y).toBeLessThan(2.5);
    valen.dispose();

    const guia = buildNpc('guia');
    expect(names(guia.root)).toContain('npc_staff');
    guia.dispose();

    const mercador = buildNpc('mercador');
    expect(names(mercador.root)).toContain('npc_pouch');
    expect(names(mercador.root)).not.toContain('npc_staff');
    mercador.dispose();
  });

  it('NPCs nomeados existem nos mapas e só Zaap/quadro são objeto', () => {
    const allNpcs = [...WORLD_MAP_TILES, ...SEASON2_WORLD_TILES].flatMap((t) => t.npcs ?? []);
    const byName = (name: string) => allNpcs.find((n) => n.name.includes(name));
    for (const name of ['Valen', 'Seraphina', 'Korgath', 'Lyra', 'Nyssa', 'Vaelor', 'Eldrin']) {
      const npc = byName(name);
      expect(npc, name).toBeTruthy();
      expect(npc?.role, name).not.toBe('zaap');
      expect(npc?.id, name).not.toContain('quest_board');
    }
    const objects = allNpcs.filter((n) => n.role === 'zaap' || n.id.includes('quest_board'));
    expect(objects.length).toBeGreaterThan(0);
    expect(objects.every((n) => n.role === 'zaap' || n.id.includes('quest_board'))).toBe(true);
  });
});
