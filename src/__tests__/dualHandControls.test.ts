import { describe, expect, it } from 'vitest';
import { HERO_MAP } from '../data/heroes';
import { DarkoriaEngine } from '../game/engine';
import { createDefaultProfile, normalizeProfile } from '../services/storage';
import { GameSettings } from '../types/game';

function createBaseSettings(): GameSettings {
  return { ...createDefaultProfile().settings };
}

describe('Dual-Hand & One-Hand Mobile Control System', () => {
  it('persiste e valida (clamp) configurações de controle ao normalizar o perfil', () => {
    const base = createDefaultProfile();
    expect(base.settings.controlMode).toBe('two_hand');
    expect(base.settings.controlSensitivity).toBeCloseTo(1.0);
    expect(base.settings.hudButtonScale).toBeCloseTo(1.0);
    expect(base.settings.hudOpacity).toBeCloseTo(0.92);
    expect(base.settings.swapControlSides).toBe(false);

    const outOfRange = {
      ...base,
      settings: {
        ...base.settings,
        controlMode: 'one_hand' as const,
        controlSensitivity: 9.9,
        hudButtonScale: 0.1,
        hudOpacity: 0.01,
        swapControlSides: true,
        actionClusterOffsetX: 999,
        actionClusterOffsetY: -999,
      },
    };
    const normalized = normalizeProfile(outOfRange);
    expect(normalized.settings.controlMode).toBe('one_hand');
    expect(normalized.settings.controlSensitivity).toBe(1.6);
    expect(normalized.settings.hudButtonScale).toBe(0.75);
    expect(normalized.settings.hudOpacity).toBe(0.45);
    expect(normalized.settings.swapControlSides).toBe(true);
    expect(normalized.settings.actionClusterOffsetX).toBe(80);
    expect(normalized.settings.actionClusterOffsetY).toBe(-60);
  });

  it('permite andar em uma direção e mirar em outra (aimX/aimY independentes de moveX/moveY)', () => {
    const engine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: createBaseSettings(),
      isPvpArena: true,
    });

    engine.step(0.016, {
      tick: 1,
      playerId: 'p1',
      moveX: 1,
      moveY: 0,
      aimX: 0,
      aimY: -1,
      castSpecial: false,
      basicAttack: false,
      defend: false,
      dodge: false,
      castSkillIndex: null,
    });

    expect(engine.player.vx).toBeGreaterThan(0);
    expect(engine.manualAimAngle).not.toBeNull();
    expect(engine.player.facingAngle).toBeCloseTo(-Math.PI / 2, 2);
  });

  it('ativa defesa (defend) apenas para heróis com suporte (Kael e Theron) e reduz velocidade', () => {
    const kael = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: createBaseSettings(),
      isPvpArena: true,
    });

    kael.step(0.016, {
      tick: 1,
      playerId: 'p1',
      moveX: 1,
      moveY: 0,
      castSpecial: false,
      basicAttack: false,
      defend: true,
      dodge: false,
      castSkillIndex: null,
    });
    expect(kael.isDefending).toBe(true);
    const guardVx = kael.player.vx;

    kael.step(0.016, {
      tick: 2,
      playerId: 'p1',
      moveX: 1,
      moveY: 0,
      castSpecial: false,
      basicAttack: false,
      defend: false,
      dodge: false,
      castSkillIndex: null,
    });
    expect(kael.isDefending).toBe(false);
    expect(guardVx).toBeLessThan(kael.player.vx);

    const morvan = new DarkoriaEngine({
      heroId: 'morvan',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.morvan.baseStats },
      settings: createBaseSettings(),
      isPvpArena: true,
    });
    morvan.step(0.016, {
      tick: 1,
      playerId: 'p1',
      moveX: 0,
      moveY: 0,
      castSpecial: false,
      basicAttack: false,
      defend: true,
      dodge: false,
      castSkillIndex: null,
    });
    expect(morvan.isDefending).toBe(false);
  });
});
