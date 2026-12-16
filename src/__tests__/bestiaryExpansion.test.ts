import { describe, expect, it } from 'vitest';
import {
  ANDROID_MONSTER_PERF_BUDGET,
  BESTIARY_BEHAVIOR_LABELS,
  BESTIARY_TIER_META,
  BestiaryBehaviorId,
  BestiaryRarityTier,
  EXPANDED_BESTIARY_CREATURES,
  EXPANDED_CREATURE_MAP,
  MAP_BESTIARY_ECOLOGY,
  REGIONAL_BOSSES,
  REGIONAL_BOSS_EVENTS,
  assertNoEggOrDragonDrop,
  computeScaledCreatureStats,
  getCreatureMaps,
  getCreatureWeaknesses,
} from '../data/bestiaryExpansion.ts';
import { BOSSES, MONSTERS } from '../data/enemies.ts';
import { WORLD_MAP_TILES } from '../data/worldMap.ts';

describe('DARKORIA Bestiary Expansion', () => {
  it('preserves all 10 existing monsters and adds 30 unique new creatures (40 total)', () => {
    expect(MONSTERS.length).toBe(10);
    expect(EXPANDED_BESTIARY_CREATURES.length).toBe(30);
    expect(MONSTERS.length + EXPANDED_BESTIARY_CREATURES.length).toBe(40);

    const existingIds = new Set<string>(MONSTERS.map((m) => m.id));
    const existingBossIds = new Set<string>(BOSSES.map((b) => b.id));
    const existingNames = new Set<string>(
      [...MONSTERS.map((m) => m.name), ...BOSSES.map((b) => b.name)].map((n) =>
        n.trim().toLowerCase()
      )
    );

    const newIds = new Set<string>();
    const newNames = new Set<string>();

    for (const c of EXPANDED_BESTIARY_CREATURES) {
      expect(existingIds.has(c.id)).toBe(false);
      expect(existingBossIds.has(c.id)).toBe(false);
      expect(newIds.has(c.id)).toBe(false);
      newIds.add(c.id);

      const lower = c.name.trim().toLowerCase();
      expect(existingNames.has(lower)).toBe(false);
      expect(newNames.has(lower)).toBe(false);
      newNames.add(lower);
    }
  });

  it('covers all 5 regions with 6 creatures each including 2 regional bosses (10 bosses total)', () => {
    const regions = ['volcanic', 'glacial', 'ancestral_forest', 'shadow', 'celestial'] as const;
    for (const region of regions) {
      const group = EXPANDED_BESTIARY_CREATURES.filter((c) => c.region === region);
      expect(group.length).toBe(6);
      expect(group.filter((c) => c.isRegionalBoss).length).toBe(2);
    }
  });

  it('supports all 6 difficulty tiers with monotonic balanced scaling', () => {
    const tiers: BestiaryRarityTier[] = [
      'comum',
      'incomum',
      'raro',
      'elite',
      'lendario',
      'chefe',
    ];
    for (let i = 0; i < tiers.length - 1; i++) {
      const curr = BESTIARY_TIER_META[tiers[i]];
      const next = BESTIARY_TIER_META[tiers[i + 1]];
      expect(next.hpMult).toBeGreaterThan(curr.hpMult);
      expect(next.damageMult).toBeGreaterThan(curr.damageMult);
      expect(next.xpMult).toBeGreaterThan(curr.xpMult);
    }

    const sample = EXPANDED_BESTIARY_CREATURES[0];
    const s1 = computeScaledCreatureStats(sample, 1, 1);
    const s2 = computeScaledCreatureStats(sample, 15, 15);
    expect(s2.hp).toBeGreaterThan(s1.hp);
    expect(s2.damage).toBeGreaterThan(s1.damage);
    expect(s2.defensePct).toBeLessThanOrEqual(0.45);
  });

  it('uses all 10 distinct AI behaviors across the expanded bestiary', () => {
    const allBehaviors = Object.keys(BESTIARY_BEHAVIOR_LABELS) as BestiaryBehaviorId[];
    expect(allBehaviors.length).toBe(10);
    const used = new Set(EXPANDED_BESTIARY_CREATURES.map((c) => c.behavior));
    for (const b of allBehaviors) {
      expect(used.has(b)).toBe(true);
    }
  });

  it('defines 10 multi-phase regional bosses (5 original + 5 new) with unique territories, events, and 3 phases each', () => {
    expect(REGIONAL_BOSSES.length).toBe(10);
    const originals = Object.values(REGIONAL_BOSS_EVENTS).filter((e) => e.origin === 'original');
    const expansions = Object.values(REGIONAL_BOSS_EVENTS).filter((e) => e.origin === 'expansion');
    expect(originals.length).toBe(5);
    expect(expansions.length).toBe(5);

    const usedCoords = new Set<string>();
    const usedTitles = new Set<string>();

    for (const boss of REGIONAL_BOSSES) {
      expect(boss.tier).toBe('chefe');
      expect(boss.bossIntroTitle).toBeTruthy();
      expect(boss.bossIntroQuote).toBeTruthy();
      expect(boss.bossPhases?.length).toBe(3);
      expect(boss.bossPhases?.map((p) => p.hpThresholdPct)).toEqual([100, 60, 25]);

      const ev = REGIONAL_BOSS_EVENTS[boss.id];
      expect(ev).toBeDefined();
      expect(ev.multiplayerSyncSafe).toBe(true);
      expect(ev.respawnCooldownSec).toBeGreaterThanOrEqual(600);
      expect(usedCoords.has(ev.canonicalCoordsKey)).toBe(false);
      expect(usedTitles.has(ev.firstKillCosmeticTitle)).toBe(false);
      usedCoords.add(ev.canonicalCoordsKey);
      usedTitles.add(ev.firstKillCosmeticTitle);
      expect(ev.resistances.length).toBeGreaterThanOrEqual(1);
      expect(ev.weaknesses.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('strictly forbids eggs and ancestral dragons in all creature rewards', () => {
    for (const c of EXPANDED_BESTIARY_CREATURES) {
      expect(assertNoEggOrDragonDrop(c)).toBe(true);
    }
  });

  it('distributes creatures across all 49 official 7x7 maps without duplicates or consecutive identical combat groups', () => {
    expect(WORLD_MAP_TILES.length).toBe(49);
    expect(MAP_BESTIARY_ECOLOGY.length).toBe(49);

    const tileIds = new Set<string>();
    const coordsKeys = new Set<string>();
    const existingBossIds = new Set<string>(BOSSES.map((b) => b.id));

    for (let i = 0; i < MAP_BESTIARY_ECOLOGY.length; i++) {
      const entry = MAP_BESTIARY_ECOLOGY[i];
      expect(tileIds.has(entry.tileId)).toBe(false);
      expect(coordsKeys.has(entry.coordsKey)).toBe(false);
      tileIds.add(entry.tileId);
      coordsKeys.add(entry.coordsKey);

      expect(entry.coords.x).toBeGreaterThanOrEqual(-3);
      expect(entry.coords.x).toBeLessThanOrEqual(3);
      expect(entry.coords.y).toBeGreaterThanOrEqual(-3);
      expect(entry.coords.y).toBeLessThanOrEqual(3);
      expect(entry.neighborCount).toBeGreaterThanOrEqual(2);
      expect(entry.neighborCount).toBeLessThanOrEqual(4);

      if (entry.isSafeZone) {
        expect(entry.commonIds).toEqual([]);
        expect(entry.specialThreatId).toBeNull();
        expect(entry.rareEncounterId).toBeNull();
        continue;
      }

      for (const id of entry.commonIds) {
        expect(EXPANDED_CREATURE_MAP[id]).toBeDefined();
      }
      expect(entry.specialThreatId).toBeTruthy();
      expect(entry.rareEncounterId).toBeTruthy();
      expect(EXPANDED_CREATURE_MAP[entry.specialThreatId!]).toBeDefined();
      expect(EXPANDED_CREATURE_MAP[entry.rareEncounterId!]).toBeDefined();
      if (entry.bossOrEventId) {
        expect(
          Boolean(EXPANDED_CREATURE_MAP[entry.bossOrEventId]) ||
            existingBossIds.has(entry.bossOrEventId)
        ).toBe(true);
      }

      if (i > 0 && !MAP_BESTIARY_ECOLOGY[i - 1].isSafeZone) {
        const prev = MAP_BESTIARY_ECOLOGY[i - 1];
        const prevSig = `${prev.commonIds.join(',')}|${prev.specialThreatId}`;
        const currSig = `${entry.commonIds.join(',')}|${entry.specialThreatId}`;
        expect(currSig).not.toBe(prevSig);
      }
    }

    // Every single expanded creature appears on at least 1 map of the 49-map grid and has weaknesses
    for (const c of EXPANDED_BESTIARY_CREATURES) {
      expect(getCreatureMaps(c.id).length).toBeGreaterThanOrEqual(1);
      expect(getCreatureWeaknesses(c).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('enforces Android performance caps', () => {
    expect(ANDROID_MONSTER_PERF_BUDGET.maxConcurrentMonsters).toBeLessThanOrEqual(36);
    expect(ANDROID_MONSTER_PERF_BUDGET.maxConcurrentElites).toBeLessThanOrEqual(8);
    expect(ANDROID_MONSTER_PERF_BUDGET.poolReuseEnabled).toBe(true);
  });
});
