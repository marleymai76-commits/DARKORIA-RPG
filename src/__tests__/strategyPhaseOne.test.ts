import { describe, expect, it } from 'vitest';
import {
  PORTAL_COOLDOWN_MS,
  advanceDailyObjective,
  advanceProfessionObjective,
  applyPortalCooldown,
  formatPortalCountdown,
  portalEdgeKey,
  portalReigniteAt,
  buildDailyObjective,
  buildDragonJourney,
  cityContractsForDate,
  createDefaultDailyObjectiveState,
  dragonChestReward,
  dragonChestStatus,
  normalizeDailyObjectiveState,
} from '../data/strategyPhaseOne';
import {
  DRAGON_UNLOCK_REQUIREMENTS,
  EGG_HATCH_TIME_DAYS,
  evaluateDragonUnlock,
  formatIncubationTimer,
} from '../data/dragonRituals';
import { createDefaultProfile, normalizeProfile } from '../services/storage';
import type { MatchResult, PlayerProfile, WorldMapTile } from '../types/game';

function matchResult(patch: Partial<MatchResult> = {}): MatchResult {
  return {
    victory: true,
    victoryType: 'boss_slain',
    heroId: 'kael',
    mapId: 'cursed_forest',
    bossId: 'drakor',
    bossDefeated: true,
    kills: 60,
    elitesDefeated: 5,
    levelReached: 10,
    damageDealt: 1000,
    specialCasts: 6,
    durationPlayedSec: 300,
    totalDurationSec: 300,
    rewards: {
      coins: 100,
      crystals: 0,
      accountXp: 50,
      heroXp: 50,
      elementalEssence: 10,
      dragonXp: 0,
      incubationGain: 0,
    },
    campaignSummary: {
      stageId: 'stage_test',
      objectiveCompleted: true,
      chestsOpened: 3,
    } as MatchResult['campaignSummary'],
    ...patch,
  };
}

describe('Fase 1 da estratégia — jornada do dragão e objetivo do dia', () => {
  it('jornada começa em achar o ovo e termina em voar/destruir na Temporada 2', () => {
    const profile = createDefaultProfile();
    const journey = buildDragonJourney(profile);
    expect(journey.steps.map((s) => s.id)).toEqual([
      'find_egg',
      'hatch',
      'grow',
      'fly',
      'destroy',
    ]);
    expect(journey.currentStep.id).toBe('find_egg');
    expect(journey.steps[1].detail).toContain('Ignar 1 dia');
    expect(journey.steps[1].detail).toContain('Aetherion 14');
  });

  it('dragão adulto na Temporada 2 está na etapa de destruir inimigos', () => {
    const base = createDefaultProfile();
    const profile: PlayerProfile = {
      ...base,
      campaign: {
        ...base.campaign,
        eggs: {
          ...base.campaign.eggs,
          ignar: { ...base.campaign.eggs.ignar, status: 'hatched' },
        },
        dragons: {
          ...base.campaign.dragons,
          ignar: { ...base.campaign.dragons.ignar, unlocked: true, level: 25 },
        },
        narrative: {
          ...base.campaign.narrative,
          season2Unlocked: true,
        } as PlayerProfile['campaign']['narrative'],
      },
      season2: {
        ...base.season2,
        season2Unlocked: true,
        defeatedTerritorialBosses: ['boss_1', 'boss_2'],
      } as PlayerProfile['season2'],
    };
    const journey = buildDragonJourney(profile);
    expect(journey.currentStep.id).toBe('destroy');
    expect(journey.currentStep.detail).toContain('2 de 16');
  });

  it('tempo de chocar por raça/raridade em dias, raro demora bem mais', () => {
    expect(EGG_HATCH_TIME_DAYS).toEqual({
      ignar: 1,
      glacius: 3,
      sylvara: 3,
      noxar: 7,
      aetherion: 14,
    });
    for (const [id, days] of Object.entries(EGG_HATCH_TIME_DAYS)) {
      const req =
        DRAGON_UNLOCK_REQUIREMENTS[id as keyof typeof EGG_HATCH_TIME_DAYS];
      expect(req.incubationDurationSec).toBe(days * 24 * 60 * 60);
      expect(req.incubationLabel).toContain(`${days} dia`);
    }
    expect(formatIncubationTimer(13 * 86400 + 4 * 3600 + 30 * 60)).toBe(
      '13d 04h 30m'
    );
  });

  it('cuidado diário aparece uma vez por dia e ovo antigo pronto não perde o nascimento', () => {
    const base = createDefaultProfile();
    const now = new Date('2026-12-26T12:00:00').getTime();
    const profile: PlayerProfile = {
      ...base,
      campaign: {
        ...base.campaign,
        eggs: {
          ...base.campaign.eggs,
          ignar: {
            ...base.campaign.eggs.ignar,
            status: 'found',
            ritualPaid: true,
            incubationEndsAt: now + 20 * 60 * 60 * 1000,
          },
        },
      },
    };
    const ev = evaluateDragonUnlock('ignar', profile, now);
    expect(ev.hatchTimeDays).toBe(1);
    expect(ev.canCareToday).toBe(true);
    expect(ev.careReductionHours).toBe(12);
    expect(ev.remainingIncubationSec).toBe(20 * 3600);

    const cared: PlayerProfile = {
      ...profile,
      campaign: {
        ...profile.campaign,
        eggs: {
          ...profile.campaign.eggs,
          ignar: { ...profile.campaign.eggs.ignar, lastCareDate: '2026-12-26' },
        },
      },
    };
    expect(evaluateDragonUnlock('ignar', cared, now).canCareToday).toBe(false);

    // Save antigo (sem dailyObjective) com ovo já pronto: nascimento preservado.
    const legacy = createDefaultProfile();
    delete legacy.dailyObjective;
    legacy.campaign.eggs.ignar = {
      ...legacy.campaign.eggs.ignar,
      status: 'found',
      incubationProgress: legacy.campaign.eggs.ignar.incubationRequired,
    };
    const normalized = normalizeProfile(legacy);
    expect(normalized.campaign.eggs.ignar.hatchTimeWaived).toBe(true);
    expect(evaluateDragonUnlock('ignar', normalized, now).readyToAwaken).toBe(
      true
    );
    // Ritual em andamento sobrevive à normalização (prazo não some).
    const ritual = createDefaultProfile();
    ritual.campaign.eggs.noxar = {
      ...ritual.campaign.eggs.noxar,
      status: 'found',
      ritualPaid: true,
      ritualStartedAt: now,
      incubationEndsAt: now + 7 * 86400 * 1000,
    };
    const normalizedRitual = normalizeProfile(ritual);
    expect(normalizedRitual.campaign.eggs.noxar.ritualPaid).toBe(true);
    expect(normalizedRitual.campaign.eggs.noxar.incubationEndsAt).toBe(
      now + 7 * 86400 * 1000
    );
  });

  it('3 contratos do dia somam 100 pontos e avançam com a partida', () => {
    const contracts = cityContractsForDate('2026-12-26');
    expect(contracts).toHaveLength(3);
    expect(contracts.reduce((sum, c) => sum + c.points, 0)).toBe(100);
    expect(cityContractsForDate('2026-12-26')).toEqual(contracts);

    const now = new Date('2026-12-26T12:00:00').getTime();
    const profile = {
      ...createDefaultProfile(),
      dailyObjective: createDefaultDailyObjectiveState(now, '2026-12-26'),
    };
    const advanced = advanceProfessionObjective(
      advanceDailyObjective(profile, matchResult(), now),
      99,
      now
    );
    const objective = buildDailyObjective(advanced, now);
    expect(objective.points).toBe(100);
    expect(objective.claimableMilestones).toEqual([40, 70, 100]);
  });

  it('profissões avançam o contrato de oficina do objetivo do dia', () => {
    // Acha um dia em que o contrato de profissões está entre os 3.
    let dateKey = '';
    for (let day = 1; day <= 60 && !dateKey; day += 1) {
      const candidate = `2027-01-${String(day).padStart(2, '0')}`;
      if (cityContractsForDate(candidate).some((c) => c.kind === 'professions')) {
        dateKey = candidate;
      }
    }
    expect(dateKey).not.toBe('');
    const now = new Date(`${dateKey}T12:00:00`).getTime();
    const profile = {
      ...createDefaultProfile(),
      dailyObjective: createDefaultDailyObjectiveState(now, dateKey),
    };
    const contract = cityContractsForDate(dateKey).find(
      (c) => c.kind === 'professions'
    )!;
    const advanced = advanceProfessionObjective(profile, contract.target, now);
    const objective = buildDailyObjective(advanced, now);
    const done = objective.contracts.find((c) => c.id === contract.id);
    expect(done?.done).toBe(true);
    expect(objective.points).toBe(contract.points);
  });

  it('perder um dia não pune: contratos renovam e o baú continua acumulando', () => {
    const yesterday = new Date('2026-12-25T12:00:00').getTime();
    const today = new Date('2026-12-26T12:00:00').getTime();
    const state = normalizeDailyObjectiveState(
      {
        date: '2026-12-25',
        contractProgress: { qualquer: 99 },
        claimedMilestones: [40, 70, 100],
        dragonChestSince: yesterday,
      },
      today,
      '2026-12-26'
    );
    expect(state.date).toBe('2026-12-26');
    expect(state.contractProgress).toEqual({});
    expect(state.claimedMilestones).toEqual([]);
    expect(state.dragonChestSince).toBe(yesterday);
  });

  it('baú do dragão acumula offline com teto de 12h e boas-vindas de 2h', () => {
    const now = new Date('2026-12-26T12:00:00').getTime();
    const welcome = createDefaultDailyObjectiveState(now, '2026-12-26');
    expect(dragonChestStatus(welcome, 10, now).hoursAccumulated).toBe(2);

    const full = dragonChestStatus(
      { ...welcome, dragonChestSince: now - 48 * 60 * 60 * 1000 },
      10,
      now
    );
    expect(full.hoursAccumulated).toBe(12);
    expect(full.full).toBe(true);
    expect(full.reward).toEqual(dragonChestReward(12, 10));
    expect(full.reward.crystals).toBe(6);
    expect(full.reward.fragments).toBe(2);
  });

  it('portal usado apaga por 3h dos dois lados e depois reacende', () => {
    const now = new Date('2026-12-26T12:00:00').getTime();
    const tile = (id: string, neighbors: WorldMapTile['neighbors'], hasZaap = false) =>
      ({ id, neighbors, hasZaap }) as WorldMapTile;
    const a = tile('a', { east: 'b' });
    const b = tile('b', { west: 'a', east: 'c', north: 'd' });
    const profile = createDefaultProfile();
    const res = applyPortalCooldown(profile, a, b, now);
    expect(res.apagado).toBe(true);
    expect(res.reacendeEm).toBe(now + PORTAL_COOLDOWN_MS);
    expect(portalEdgeKey('a', 'b')).toBe(portalEdgeKey('b', 'a'));
    expect(portalReigniteAt(res.profile, 'b', 'a', now)).toBe(
      now + PORTAL_COOLDOWN_MS
    );
    expect(
      portalReigniteAt(res.profile, 'b', 'a', now + PORTAL_COOLDOWN_MS + 1)
    ).toBeNull();
    expect(formatPortalCountdown(now + PORTAL_COOLDOWN_MS, now)).toBe('3h 00m');
  });

  it('portal não apaga se isso prendesse o jogador sem saída', () => {
    const now = new Date('2026-12-26T12:00:00').getTime();
    const tile = (id: string, neighbors: WorldMapTile['neighbors'], hasZaap = false) =>
      ({ id, neighbors, hasZaap }) as WorldMapTile;
    const a = tile('a', { east: 'b' });
    const deadEnd = tile('b', { west: 'a' });
    const profile = createDefaultProfile();
    const res = applyPortalCooldown(profile, a, deadEnd, now);
    expect(res.apagado).toBe(false);
    expect(portalReigniteAt(res.profile, 'b', 'a', now)).toBeNull();

    // Com Zaap no destino, sempre há caminho de volta: pode apagar.
    const withZaap = tile('b', { west: 'a' }, true);
    expect(applyPortalCooldown(profile, a, withZaap, now).apagado).toBe(true);
  });
});
