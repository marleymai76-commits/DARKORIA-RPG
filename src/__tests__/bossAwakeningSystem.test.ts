import { describe, expect, it } from 'vitest';
import {
  BOSS_STATE_LABELS,
  HUNT_STALE_RECOVERY_MS,
  MAX_CONCURRENT_ACTIVE_BOSS_EVENTS,
  REGION_AWAKENING_ENVIRONMENT,
  buildRegionalAlertPayload,
  countActiveBossEvents,
  createInitialBossAwakeningRegistry,
  getTemporaryInvasionModifiers,
  recordHuntRewardClaim,
  recoverInterruptedEvents,
  tickBossAwakeningRegistry,
  transitionBossState,
} from '../data/bossAwakeningSystem.ts';
import { REGIONAL_BOSSES } from '../data/bestiaryExpansion.ts';

describe('DARKORIA Dynamic Boss Awakening System (10 Bosses)', () => {
  it('initializes all 10 regional bosses in dormant state with all 7 state labels defined', () => {
    const reg = createInitialBossAwakeningRegistry(1000);
    expect(Object.keys(reg).length).toBe(10);
    expect(Object.keys(BOSS_STATE_LABELS).length).toBe(7);
    for (const boss of REGIONAL_BOSSES) {
      expect(reg[boss.id].state).toBe('dormant');
    }
    expect(countActiveBossEvents(reg)).toBe(0);
  });

  it('transitions strictly through all 7 states and rejects invalid jumps', () => {
    let reg = createInitialBossAwakeningRegistry(1000);
    const id = 'furnace_titan';

    // Invalid jump rejected
    const bad = transitionBossState(reg, id, 'hunt_active', 1500);
    expect(bad.ok).toBe(false);

    // Valid lifecycle
    const steps = [
      'awakening_signs',
      'regional_threat',
      'boss_awakened',
      'hunt_active',
      'boss_defeated',
      'respawn_cooldown',
    ] as const;

    let t = 2000;
    for (const s of steps) {
      const res = transitionBossState(reg, id, s, t, 'player_1');
      expect(res.ok).toBe(true);
      reg = res.registry;
      expect(reg[id].state).toBe(s);
      t += 1000;
    }

    // Back to dormant after cooldown tick
    const cdEnd = reg[id].cooldownEndsAtMs!;
    const afterTick = tickBossAwakeningRegistry(reg, cdEnd + 1);
    expect(afterTick[id].state).toBe('dormant');
    expect(afterTick[id].totalDefeats).toBe(1);
  });

  it('enforces max concurrent active boss events for Android performance', () => {
    let reg = createInitialBossAwakeningRegistry(1000);
    expect(MAX_CONCURRENT_ACTIVE_BOSS_EVENTS).toBe(2);

    expect(transitionBossState(reg, 'furnace_titan', 'awakening_signs', 1100).ok).toBe(true);
    reg = transitionBossState(reg, 'furnace_titan', 'awakening_signs', 1100).registry;
    reg = transitionBossState(reg, 'ice_titan', 'awakening_signs', 1200).registry;
    expect(countActiveBossEvents(reg)).toBe(2);

    const third = transitionBossState(reg, 'abyss_horror', 'awakening_signs', 1300);
    expect(third.ok).toBe(false);
    expect(third.reason).toContain('Limite máximo');
  });

  it('applies temporary invasion modifiers only during preparation and restores normal state after defeat', () => {
    let reg = createInitialBossAwakeningRegistry(1000);
    expect(getTemporaryInvasionModifiers(reg, '3,-2')).toBeNull();

    reg = transitionBossState(reg, 'furnace_titan', 'awakening_signs', 1000).registry;
    const mod = getTemporaryInvasionModifiers(reg, '3,-2');
    expect(mod).not.toBeNull();
    expect(mod?.temporaryOnly).toBe(true);
    expect(mod?.aggroMult).toBeGreaterThan(1);

    reg = transitionBossState(reg, 'furnace_titan', 'regional_threat', 2000).registry;
    expect(getTemporaryInvasionModifiers(reg, '3,-2')).not.toBeNull();

    reg = transitionBossState(reg, 'furnace_titan', 'boss_awakened', 3000).registry;
    expect(getTemporaryInvasionModifiers(reg, '3,-2')).toBeNull();
  });

  it('generates required regional alerts with autoTeleport strictly false', () => {
    let reg = createInitialBossAwakeningRegistry(1000);
    reg = transitionBossState(reg, 'aether_colossus', 'awakening_signs', 1000).registry;
    const a1 = buildRegionalAlertPayload(reg.aether_colossus);
    expect(a1?.headline).toBe('UMA PRESENÇA ANTIGA FOI DETECTADA');
    expect(a1?.autoTeleport).toBe(false);

    reg = transitionBossState(reg, 'aether_colossus', 'regional_threat', 2000).registry;
    expect(buildRegionalAlertPayload(reg.aether_colossus)?.headline).toBe(
      'O CHEFE REGIONAL ESTÁ DESPERTANDO'
    );

    reg = transitionBossState(reg, 'aether_colossus', 'boss_awakened', 3000).registry;
    reg = transitionBossState(reg, 'aether_colossus', 'hunt_active', 4000, 'p1').registry;
    expect(buildRegionalAlertPayload(reg.aether_colossus)?.headline).toBe(
      'A CAÇADA LENDÁRIA COMEÇOU'
    );

    reg = transitionBossState(reg, 'aether_colossus', 'boss_defeated', 5000).registry;
    expect(buildRegionalAlertPayload(reg.aether_colossus)?.headline).toBe(
      'O CHEFE FOI DERROTADO'
    );
  });

  it('prevents duplicate reward claims and tracks first-kill bonus accurately', () => {
    let reg = createInitialBossAwakeningRegistry(1000);
    for (const s of ['awakening_signs', 'regional_threat', 'boss_awakened', 'hunt_active', 'boss_defeated'] as const) {
      reg = transitionBossState(reg, 'king_of_the_condemned', s, 2000, 'p1').registry;
    }

    const first = recordHuntRewardClaim(reg, 'king_of_the_condemned', 'p1');
    expect(first.granted).toBe(true);
    expect(first.isFirstKill).toBe(true);
    reg = first.registry;

    const dup = recordHuntRewardClaim(reg, 'king_of_the_condemned', 'p1');
    expect(dup.granted).toBe(false);
    expect(dup.isFirstKill).toBe(false);
  });

  it('recovers stale interrupted hunts safely after disconnect window', () => {
    let reg = createInitialBossAwakeningRegistry(1000);
    for (const s of ['awakening_signs', 'regional_threat', 'boss_awakened', 'hunt_active'] as const) {
      reg = transitionBossState(reg, 'forest_colossus', s, 1000, 'p1').registry;
    }
    const recovered = recoverInterruptedEvents(reg, 1000 + HUNT_STALE_RECOVERY_MS + 10);
    expect(recovered.forest_colossus.state).toBe('boss_awakened');
  });

  it('defines distinct environmental effects for all 5 regions', () => {
    const regions = ['volcanic', 'glacial', 'ancestral_forest', 'shadow', 'celestial'] as const;
    const weatherSet = new Set(regions.map((r) => REGION_AWAKENING_ENVIRONMENT[r].weatherEffect));
    expect(weatherSet.size).toBe(5);
  });
});
