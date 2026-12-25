import { describe, expect, it } from 'vitest';
import {
  getHeroEffectiveStats,
  getHeroEvolutionTier,
  getHeroUpgradeCost,
  getHeroXpForLevel,
  grantHeroXp,
  HERO_MAX_LEVEL,
} from '../data/heroes';
import { getDragonEvolutionStage, getDragonXpForLevel, grantDragonXp } from '../data/dragons';
import {
  DRAGON_RITUAL_MATERIALS,
  DRAGON_UNLOCK_REQUIREMENTS,
  rollDragonRitualDrops,
} from '../data/dragonRituals';
import { MARKET_CATALOG_MAP } from '../data/market';
import { createDailyMissions } from '../data/equipment';
import { createWeeklyMissions } from '../data/progression';
import { applyMatchResultToProfile, createDefaultProfile } from '../services/storage';
import type { MatchResult } from '../types/game';

/**
 * Reorganização de missões/progressão/drops (2026-12-25):
 * - XP do herói vira nível (antes só acumulava e o herói ficava no Nv.1);
 * - materiais de ritual dos dragões existem no catálogo, senão o servidor
 *   rejeitava o drop e eles sumiam da bolsa ao sincronizar;
 * - ritmo de evolução alcançável para herói e dragão.
 */
describe('Evolução do herói por XP', () => {
  it('XP suficiente sobe de nível e guarda o resto', () => {
    const need = getHeroXpForLevel(1);
    const r = grantHeroXp(1, 0, need + 50);
    expect(r.level).toBe(2);
    expect(r.xp).toBe(50);
    expect(r.leveledUp).toBe(true);
  });

  it('backlog de XP acumulado converte em vários níveis de uma vez', () => {
    const r = grantHeroXp(1, 20000, 600);
    expect(r.level).toBeGreaterThanOrEqual(15);
    expect(r.levelsGained).toBeGreaterThanOrEqual(14);
  });

  it('não passa do nível máximo', () => {
    const r = grantHeroXp(HERO_MAX_LEVEL - 1, 0, 10_000_000);
    expect(r.level).toBe(HERO_MAX_LEVEL);
    expect(r.xp).toBe(0);
  });

  it('custo de atalho com ouro continua alcançável até o fim', () => {
    expect(getHeroUpgradeCost(1)).toBeLessThan(200);
    expect(getHeroUpgradeCost(20)).toBeLessThan(5000);
    expect(getHeroUpgradeCost(59)).toBeLessThan(1_000_000);
  });

  it('patamares e atributos acompanham o nível', () => {
    expect(getHeroEvolutionTier(1).label).toBe('Novato');
    expect(getHeroEvolutionTier(10).label).toBe('Veterano');
    expect(getHeroEvolutionTier(25).label).toBe('Mestre');
    expect(getHeroEvolutionTier(40).label).toBe('Lendário');
    const base = getHeroEffectiveStats('kael', 1);
    const strong = getHeroEffectiveStats('kael', 40);
    expect(strong.maxHp).toBeGreaterThan(base.maxHp);
    expect(strong.damage).toBeGreaterThan(base.damage);
    expect(strong.critChance).toBeGreaterThan(base.critChance);
    expect(strong.armor).toBeGreaterThan(base.armor);
  });

  it('fim de partida aplica XP e sobe o nível no perfil', () => {
    const profile = createDefaultProfile();
    const result: MatchResult = {
      victory: true,
      victoryType: 'boss_slain',
      heroId: 'kael',
      mapId: 'cursed_forest',
      bossId: 'drakor',
      bossDefeated: true,
      kills: 120,
      elitesDefeated: 4,
      miniBossesDefeated: 1,
      levelReached: 8,
      damageDealt: 5000,
      specialCasts: 6,
      durationPlayedSec: 480,
      totalDurationSec: 600,
      rewards: {
        coins: 900,
        crystals: 24,
        accountXp: 700,
        heroXp: 2000,
        elementalEssence: 120,
        dragonXp: 0,
        incubationGain: 40,
      },
      lootDrops: [],
    };
    const next = applyMatchResultToProfile(profile, result);
    expect(next.heroLevels.kael).toBeGreaterThan(1);
    // Missão diária de elites avança com os elites derrotados.
    const eliteMission = next.missions.find((m) => m.id === 'm_elites_3');
    expect(eliteMission?.progress).toBe(3);
  });
});

describe('Evolução do dragão', () => {
  it('estágios mudam nos níveis certos', () => {
    expect(getDragonEvolutionStage(1).stage).toBe('filhote');
    expect(getDragonEvolutionStage(11).stage).toBe('jovem');
    expect(getDragonEvolutionStage(21).stage).toBe('adulto');
    expect(getDragonEvolutionStage(31).stage).toBe('ancestral');
    expect(getDragonEvolutionStage(41).stage).toBe('lendario');
  });

  it('ritmo: Adulto em dezenas de partidas, não centenas', () => {
    const xpPerMatch = 670; // partida boa típica com dragão ativo
    let total = 0;
    for (let lv = 1; lv < 21; lv++) total += getDragonXpForLevel(lv);
    const matches = total / xpPerMatch;
    expect(matches).toBeGreaterThan(12);
    expect(matches).toBeLessThan(35);
  });

  it('grantDragonXp sobe de estágio', () => {
    const { dragon } = grantDragonXp(
      {
        dragonId: 'ignar',
        unlocked: true,
        level: 20,
        xp: getDragonXpForLevel(20) - 10,
        totalKillsAssisted: 0,
        hatchedAt: 0,
      },
      50
    );
    expect(dragon.level).toBe(21);
    expect(getDragonEvolutionStage(dragon.level).stage).toBe('adulto');
  });
});

describe('Drops de evolução no mapa', () => {
  it('todo material de ritual existe no catálogo (servidor aceita e guarda)', () => {
    for (const itemId of Object.keys(DRAGON_RITUAL_MATERIALS)) {
      expect(MARKET_CATALOG_MAP[itemId], itemId).toBeTruthy();
      // Não é vendido na loja: só cai no mapa.
      expect(MARKET_CATALOG_MAP[itemId].dailyStock).toBe(0);
    }
  });

  it('requisitos de ritual são alcançáveis', () => {
    for (const req of Object.values(DRAGON_UNLOCK_REQUIREMENTS)) {
      for (const mat of req.materials) {
        expect(mat.qty).toBeLessThanOrEqual(45);
        expect(MARKET_CATALOG_MAP[mat.itemId], mat.itemId).toBeTruthy();
      }
    }
  });

  it('elite e chefe realmente rolam fragmento de ritual', () => {
    let fragDrops = 0;
    for (let i = 0; i < 400; i++) {
      const drops = rollDragonRitualDrops({
        category: 'elite',
        sourceName: 'Teste',
        eggId: 'ignar',
      });
      fragDrops += drops.filter((d) => d.itemId === 'drg_frag_ignar').length;
    }
    // Chance esperada ~42% por elite na região do dragão.
    expect(fragDrops).toBeGreaterThan(100);

    let coreDrops = 0;
    for (let i = 0; i < 400; i++) {
      const drops = rollDragonRitualDrops({
        category: 'chefe_lendario',
        sourceName: 'Teste',
        eggId: 'aetherion',
      });
      coreDrops += drops.filter((d) => d.itemId === 'drg_core_aetherion').length;
    }
    expect(coreDrops).toBeGreaterThan(20);
  });
});

describe('Missões reorganizadas', () => {
  it('diárias e semanais têm missão de elites com recompensa de evolução', () => {
    const daily = createDailyMissions();
    const weekly = createWeeklyMissions();
    const dailyElites = daily.find((m) => m.type === 'elites');
    const weeklyElites = weekly.find((m) => m.type === 'elites');
    expect(dailyElites?.rewardEssence).toBeGreaterThan(0);
    expect(weeklyElites?.rewardEssence).toBeGreaterThan(0);
    expect(daily.some((m) => m.type === 'chests')).toBe(true);
    expect(daily.find((m) => m.type === 'bosses')?.rewardFragments).toBeGreaterThan(0);
  });
});
