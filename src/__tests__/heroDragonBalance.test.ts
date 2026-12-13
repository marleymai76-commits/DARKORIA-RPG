import { describe, expect, it } from 'vitest';
import { calculateAccountLegacyBonus, getProfileLegacyBonus } from '../data/accountLegacy';
import {
  BALANCED_HEROES,
  DRAGON_SYNERGY_DEFINITIONS,
  resolveHeroDragonSynergy,
} from '../data/balancedHeroes';
import {
  BATTLE_PASS_HERO_MILESTONES,
  BATTLE_PASS_TIERS,
} from '../data/battlePass';
import { DRAGON_SYNERGIES } from '../data/dragonSynergies';
import { HERO_MAP, HERO_RARITY_META } from '../data/heroes';
import {
  calculateDynamicEnemyScaling,
  calculateDynamicHeroPower,
} from '../data/villains';
import { DarkoriaEngine, EnemyEntity } from '../game/engine';
import {
  CHAPTER_ATMOSPHERE_BY_ID,
  resolveBiomePaletteForScene,
} from '../game/three/materials';
import {
  applyMatchResultToProfile,
  createDefaultProfile,
  getCombinedHeroCombatStats,
} from '../services/storage';
import {
  CampaignChapterId,
  CampaignDifficulty,
  DragonId,
  GameSettings,
  HeroId,
  NetworkInputCommand,
} from '../types/game';

function createTestSettings(overrides?: Partial<GameSettings>): GameSettings {
  const base = createDefaultProfile().settings;
  return {
    ...base,
    sfxEnabled: false,
    bgmEnabled: false,
    ...overrides,
  };
}

function makeInput(overrides?: Partial<NetworkInputCommand>): NetworkInputCommand {
  return {
    tick: 1,
    playerId: 'balance_test',
    moveX: 0,
    moveY: 0,
    castSpecial: false,
    ...overrides,
  };
}

function makeEnemy(id: number, overrides: Partial<EnemyEntity>): EnemyEntity {
  return {
    id,
    kind: 'monster',
    enemyCategory: 'comum',
    name: 'Alvo Teste',
    x: 1000,
    y: 1000,
    vx: 0,
    vy: 0,
    radius: 22,
    hp: 2000,
    maxHp: 2000,
    damage: 10,
    speed: 0,
    xpValue: 20,
    facingAngle: 0,
    walkPhase: 0,
    hitFlashTimer: 0,
    primaryColor: '#475569',
    accentColor: '#94A3B8',
    behavior: 'chase',
    actionTimer: 5,
    secondaryTimer: 0,
    chargeVx: 0,
    chargeVy: 0,
    chargeTimer: 0,
    bossAttackIndex: 0,
    slowTimer: 0,
    poisonTimer: 0,
    poisonDps: 0,
    poisonTickAccum: 0,
    burnTimer: 0,
    burnDps: 0,
    burnTickAccum: 0,
    ...overrides,
  };
}

describe('Balanceamento Tático de Heróis, Sinergias Dracônicas e Legado da Conta', () => {
  it('define todos os 5 heróis e 5 dragões com modificadores finitos e valores exatos de DRAGON_SYNERGIES', () => {
    const heroIds: HeroId[] = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
    const dragonIds: DragonId[] = ['ignar', 'glacius', 'noxar', 'sylvara', 'aetherion'];

    for (const hid of heroIds) {
      const h = BALANCED_HEROES[hid];
      expect(h).toBeDefined();
      expect(h.balance.bossDamageMultiplier).toBeGreaterThan(1);
      expect(h.balance.shieldBreakMultiplier).toBeGreaterThan(0);
      expect(h.balance.crowdControlPower).toBeGreaterThan(0);
      expect(h.synergyPassive.favoredElements.length).toBeGreaterThanOrEqual(2);
      expect(Number.isFinite(h.synergyPassive.elementalSynergyBonusPct)).toBe(true);
    }

    for (const did of dragonIds) {
      const d = DRAGON_SYNERGIES[did];
      expect(d).toBe(DRAGON_SYNERGY_DEFINITIONS[did]);
      expect(d.multipliers.damageMultiplier).toBeGreaterThan(1);
      expect(d.multipliers.attackSpeedMultiplier).toBeGreaterThanOrEqual(1);
      expect(d.multipliers.statusPotencyMultiplier).toBeGreaterThan(1);
      expect(d.reaction.bonusMultiplier).toBeGreaterThan(1);
      expect(d.favoredHeroIds.length).toBeGreaterThanOrEqual(2);
    }

    expect(DRAGON_SYNERGIES.ignar.reaction.bonusMultiplier).toBe(1.4);
    expect(DRAGON_SYNERGIES.aetherion.multipliers.bossDamageBonusPct).toBe(0.18);
    expect(DRAGON_SYNERGIES.sylvara.passiveAura.heroBuffPct).toBe(0.15);

    const kaelIgnar = resolveHeroDragonSynergy('kael', 'ignar');
    expect(kaelIgnar.isFavoredElement).toBe(true);
    expect(kaelIgnar.isFavoredHero).toBe(true);
    expect(kaelIgnar.heroSynergyBonusPct).toBeCloseTo(0.12, 4);

    const kaelGlacius = resolveHeroDragonSynergy('kael', 'glacius');
    expect(kaelGlacius.isFavoredElement).toBe(false);
    expect(kaelGlacius.heroSynergyBonusPct).toBe(0);
  });

  it('aplica auras passivas e bônus de elemento favorecido por herói no DarkoriaEngine', () => {
    const kaelWithIgnar = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'ignar', level: 5 },
      isPvpArena: true,
    });
    // Brasa do Soberano (+0.10) + Kael favored (+0.12) = 1.97 critMultiplier
    expect(kaelWithIgnar.player.critMultiplier).toBeCloseTo(1.97, 3);

    const rykerWithNoxar = new DarkoriaEngine({
      heroId: 'ryker',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.ryker.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'noxar', level: 5 },
      isPvpArena: true,
    });
    expect(rykerWithNoxar.player.attackSpeed).toBeGreaterThan(
      HERO_MAP.ryker.baseStats.attackSpeed
    );
  });

  it('executa Ignis Detonation, Estilhaçamento Gélido, Sifão das Sombras, Esporos Corrosivos e Julgamento Solar', () => {
    // 1. Ignar: Detonação Ígnea em alvo queimado via crítico
    const kaelIgnar = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats, critChance: 1.0 },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'ignar', level: 10 },
      isPvpArena: true,
    });
    const bossBurned = makeEnemy(9001, {
      kind: 'boss',
      enemyCategory: 'chefe_lendario',
      x: kaelIgnar.player.x + 50,
      y: kaelIgnar.player.y,
      hp: 5000,
      maxHp: 5000,
      radius: 40,
      burnTimer: 2.0,
    });
    kaelIgnar.enemies.push(bossBurned);
    kaelIgnar.step(0.05, makeInput({ castSkillIndex: 1 }));
    expect(bossBurned.hp).toBeLessThan(5000);
    expect(bossBurned.reactionCooldownTimer).toBeGreaterThan(0);

    // 2. Glacius: Estilhaçamento Gélido consome gelo e reduz velocidade de ataque
    const lunaraGlacius = new DarkoriaEngine({
      heroId: 'lunara',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.lunara.baseStats, critChance: 1.0 },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'glacius', level: 10 },
      isPvpArena: true,
    });
    const frosted = makeEnemy(9002, {
      x: lunaraGlacius.player.x + 120,
      y: lunaraGlacius.player.y,
      slowTimer: 3.0,
    });
    lunaraGlacius.enemies.push(frosted);
    for (let i = 0; i < 12; i++) {
      lunaraGlacius.step(0.03, makeInput({ castSkillIndex: i === 0 ? 1 : undefined }));
    }
    expect(frosted.slowTimer).toBe(0);
    expect(frosted.attackSlowTimer).toBeGreaterThan(0);

    // 3. Noxar: Sifão das Sombras cura 4% e reduz cooldown de dash do Ryker em crits
    const rykerNox = new DarkoriaEngine({
      heroId: 'ryker',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.ryker.baseStats, critChance: 1.0 },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'noxar', level: 5 },
      isPvpArena: true,
    });
    rykerNox.player.hp = Math.round(rykerNox.player.maxHp * 0.5);
    const prevNoxHp = rykerNox.player.hp;
    rykerNox.step(0.016, makeInput({ moveX: 1, moveY: 0, dodge: true }));
    const cdAfterDash = rykerNox.getHudSnapshot().dodge.cooldown;
    const dummy = makeEnemy(9003, {
      x: rykerNox.player.x + 65,
      y: rykerNox.player.y,
    });
    rykerNox.enemies.push(dummy);
    rykerNox.step(0.02, makeInput({ castSkillIndex: 1 }));
    expect(rykerNox.getHudSnapshot().dodge.cooldown).toBeLessThan(cdAfterDash - 0.35);
    expect(rykerNox.player.hp).toBeGreaterThan(prevNoxHp);

    // 4. Sylvara: Esporos Corrosivos detonam 3 acúmulos em blindados e geram cura contínua
    const theronSylva = new DarkoriaEngine({
      heroId: 'theron',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.theron.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'sylvara', level: 10 },
      isPvpArena: true,
    });
    theronSylva.player.hp = Math.round(theronSylva.player.maxHp * 0.5);
    const prevSylvaHp = theronSylva.player.hp;
    const armoredElite = makeEnemy(9004, {
      enemyCategory: 'elite',
      modifiers: ['blindado'],
      x: theronSylva.player.x + 60,
      y: theronSylva.player.y,
      poisonTimer: 4.0,
      poisonStacks: 3,
      shieldHp: 20,
      shieldMaxHp: 20,
    });
    theronSylva.enemies.push(armoredElite);
    theronSylva.step(0.05, makeInput({ castSkillIndex: 1 }));
    expect(armoredElite.shieldHp).toBe(0);
    expect(armoredElite.poisonStacks).toBe(0);
    expect(theronSylva.player.hp).toBeGreaterThan(prevSylvaHp);

    // 5. Aetherion: Julgamento Solar ao ativar Ultimate concede escudo de 20% maxHp
    const theronAether = new DarkoriaEngine({
      heroId: 'theron',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.theron.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'aetherion', level: 10 },
      isPvpArena: true,
    });
    theronAether.ultimateCharge = 100;
    const ultTarget = makeEnemy(9005, {
      kind: 'boss',
      enemyCategory: 'chefe_lendario',
      x: theronAether.player.x + 90,
      y: theronAether.player.y,
      hp: 4000,
      maxHp: 4000,
    });
    theronAether.enemies.push(ultTarget);
    theronAether.step(0.02, makeInput({ castSkillIndex: 4 }));
    expect(theronAether.playerAbsorbShieldHp).toBe(Math.round(theronAether.player.maxHp * 0.2));
    expect(ultTarget.hp).toBeLessThan(4000);
  });

  it('calcula AccountLegacyBonus e aplica bônus globais nos atributos e recompensas da conta', () => {
    const legacy = calculateAccountLegacyBonus(
      { kael: 10, lunara: 5, morvan: 5, ryker: 5, theron: 5 },
      { ignar: 10, glacius: 5, noxar: 5, sylvara: 0, aetherion: 0 }
    );
    expect(legacy.totalHeroLevels).toBe(30);
    expect(legacy.globalDamagePct).toBeCloseTo(0.12, 4);
    expect(legacy.globalMaxHpPct).toBeCloseTo(0.12, 4);
    // sylvara: 0 || 1 -> 1; aetherion: 0 || 1 -> 1; total = 22 -> 4 steps
    expect(legacy.totalDragonLevels).toBe(22);
    expect(legacy.globalEssenceGainPct).toBeCloseTo(0.12, 4);
    expect(legacy.globalCoinsGainPct).toBeCloseTo(0.08, 4);

    const baseProfile = createDefaultProfile();
    const leveledProfile = createDefaultProfile();
    leveledProfile.unlockedHeroes = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];
    leveledProfile.heroLevels = { kael: 6, lunara: 5, morvan: 5, ryker: 5, theron: 5 };
    leveledProfile.campaign.dragons.ignar = {
      ...leveledProfile.campaign.dragons.ignar,
      unlocked: true,
      level: 10,
    };

    const profileLegacy = getProfileLegacyBonus(leveledProfile);
    expect(profileLegacy.globalDamagePct).toBeGreaterThan(
      getProfileLegacyBonus(baseProfile).globalDamagePct
    );
    expect(profileLegacy.globalCoinsGainPct).toBeCloseTo(0.04, 4);
    expect(profileLegacy.globalEssenceGainPct).toBeCloseTo(0.06, 4);

    const baseStats = getCombinedHeroCombatStats(baseProfile, 'kael');
    const boostedStats = getCombinedHeroCombatStats(leveledProfile, 'kael');
    expect(boostedStats.damage).toBeGreaterThan(baseStats.damage);
    expect(boostedStats.maxHp).toBeGreaterThan(baseStats.maxHp);

    const updated = applyMatchResultToProfile(leveledProfile, {
      victory: true,
      victoryType: 'boss_slain',
      heroId: 'kael',
      mapId: 'cursed_forest',
      bossId: 'drakor',
      kills: 20,
      damageDealt: 3000,
      durationPlayedSec: 120,
      totalDurationSec: 600,
      levelReached: 4,
      bossDefeated: true,
      specialCasts: 3,
      rewards: {
        coins: 100,
        crystals: 5,
        accountXp: 100,
        heroXp: 100,
        elementalEssence: 100,
        dragonXp: 0,
        incubationGain: 0,
        ancestralFragments: 1,
      },
    });
    expect(updated.coins).toBe(leveledProfile.coins + 104);
    expect(updated.campaign.elementalEssence).toBe(
      leveledProfile.campaign.elementalEssence + 106
    );
  });

  it('garante raridades dos 5 heróis, bloqueio de moedas do Theron (Épico) e recompensas do Passe de Batalha', () => {
    expect(HERO_MAP.kael.rarity).toBe('comum');
    expect(HERO_MAP.lunara.rarity).toBe('raro');
    expect(HERO_MAP.morvan.rarity).toBe('raro');
    expect(HERO_MAP.ryker.rarity).toBe('raro_superior');
    expect(HERO_MAP.theron.rarity).toBe('epico');

    expect(HERO_RARITY_META.comum.powerMultiplier).toBe(1.0);
    expect(HERO_RARITY_META.raro.powerMultiplier).toBe(1.12);
    expect(HERO_RARITY_META.raro_superior.powerMultiplier).toBe(1.12);
    expect(HERO_RARITY_META.epico.powerMultiplier).toBe(1.25);

    // Theron (Épico) só desbloqueia com 1.500 Cristais ou Passe Premium Nv. 30 (nunca com Moedas)
    expect(HERO_MAP.theron.allowCoinUnlock).toBe(false);
    expect(HERO_MAP.theron.unlockCostCoins).toBe(0);
    expect(HERO_MAP.theron.unlockCostCrystals).toBe(1500);
    expect(HERO_MAP.theron.baseStats.maxHp).toBeGreaterThan(HERO_MAP.kael.baseStats.maxHp);

    const lv10 = BATTLE_PASS_TIERS.find((l) => l.level === 10);
    const lv15 = BATTLE_PASS_TIERS.find((l) => l.level === 15);
    const lv22 = BATTLE_PASS_TIERS.find((l) => l.level === 22);
    const lv30 = BATTLE_PASS_TIERS.find((l) => l.level === 30);
    expect(lv10?.free.heroId ?? lv10?.free.unlockHeroId).toBe('lunara');
    expect(lv15?.premium.heroId ?? lv15?.premium.unlockHeroId).toBe('morvan');
    expect(lv22?.premium.heroId ?? lv22?.premium.unlockHeroId).toBe('ryker');
    expect(lv30?.premium.unlockHeroId ?? lv30?.premium.heroId).toBe('theron');
    expect(BATTLE_PASS_HERO_MILESTONES.find((m) => m.heroId === 'theron')?.level).toBe(30);
  });

  it('calcula escalonamento dinâmico de monstros mantendo ~35% de vantagem para herói forte nos capítulos 1..7', () => {
    const kaelBasePower = calculateDynamicHeroPower({
      heroId: 'kael',
      heroLevel: 1,
      equippedPowerPct: 0,
      activeDragonLevel: 0,
    });
    const theronHighPower = calculateDynamicHeroPower({
      heroId: 'theron',
      heroLevel: 25,
      equippedPowerPct: 1.4,
      activeDragonLevel: 18,
    });
    expect(theronHighPower).toBeGreaterThan(kaelBasePower * 2);

    const difficulties: CampaignDifficulty[] = ['normal', 'dificil', 'lendaria', 'pesadelo'];
    for (const diff of difficulties) {
      const lowScale = calculateDynamicEnemyScaling({
        heroEffectivePower: kaelBasePower,
        chapterNumber: 1,
        difficulty: diff,
        progressRatio: 0.25,
      });
      const highScale = calculateDynamicEnemyScaling({
        heroEffectivePower: theronHighPower,
        chapterNumber: 7,
        difficulty: diff,
        progressRatio: 0.75,
      });

      expect(lowScale.hpMult).toBeGreaterThanOrEqual(1);
      expect(lowScale.damageMult).toBeGreaterThanOrEqual(1);
      expect(highScale.hpMult).toBeGreaterThan(lowScale.hpMult);
      expect(highScale.damageMult).toBeGreaterThan(lowScale.damageMult);
      expect(highScale.aggressionMult).toBeLessThanOrEqual(1.45);
      expect(highScale.eliteChanceBonus).toBeLessThanOrEqual(0.18);
      // 65% de reação sobre o excesso preserva vantagem ao jogador vs crescimento 1:1
      expect(highScale.hpMult).toBeLessThanOrEqual(4.2);
    }
  });

  it('implementa Esquiva de 2 cargas (3.5s), congelamento por atordoamento, passivas do Theron e atmosferas dos 7 capítulos', () => {
    // 1. Esquiva com 2 cargas: permite 2 dashes seguidos, bloqueia 3º e recarrega após 3.5s
    const dodgeEngine = new DarkoriaEngine({
      heroId: 'kael',
      mapId: 'cursed_forest',
      effectiveStats: { ...HERO_MAP.kael.baseStats },
      settings: createTestSettings(),
      isPvpArena: true,
    });
    expect(dodgeEngine.getHudSnapshot().dodge.charges).toBe(2);

    dodgeEngine.step(0.016, makeInput({ moveX: 1, moveY: 0, dodge: true }));
    expect(dodgeEngine.getHudSnapshot().dodge.charges).toBe(1);

    // Aguarda i-frames/duração ativa do dash (0.25s) antes da 2ª esquiva imediata
    for (let i = 0; i < 6; i++) {
      dodgeEngine.step(0.05, makeInput({ moveX: 1, moveY: 0 }));
    }
    dodgeEngine.step(0.016, makeInput({ moveX: 1, moveY: 0, dodge: true }));
    expect(dodgeEngine.getHudSnapshot().dodge.charges).toBe(0);

    // 3º dash sem cargas não pode disparar
    for (let i = 0; i < 6; i++) {
      dodgeEngine.step(0.05, makeInput({ moveX: 1, moveY: 0 }));
    }
    dodgeEngine.step(0.016, makeInput({ moveX: 1, moveY: 0, dodge: true }));
    expect(dodgeEngine.dodgeActiveTimer).toBe(0);

    // Recarrega 1 carga ao completar 3.5s
    for (let i = 0; i < 70; i++) {
      dodgeEngine.step(0.05, makeInput());
    }
    expect(dodgeEngine.getHudSnapshot().dodge.charges).toBeGreaterThanOrEqual(1);

    // 2. Stun congela movimento do inimigo e Esmagamento Rúnico + Convocação Suprema do Theron funcionam
    const theronEngine = new DarkoriaEngine({
      heroId: 'theron',
      mapId: 'deep_dungeon',
      effectiveStats: { ...HERO_MAP.theron.baseStats },
      settings: createTestSettings(),
      activeDragon: { dragonId: 'aetherion', level: 10 },
      isPvpArena: true,
    });
    const stunnedMob = makeEnemy(9101, {
      x: theronEngine.player.x + 250,
      y: theronEngine.player.y,
      speed: 140,
      stunTimer: 1.0,
    });
    const startMobX = stunnedMob.x;
    theronEngine.enemies.push(stunnedMob);
    theronEngine.step(0.05, makeInput());
    expect(stunnedMob.x).toBe(startMobX);

    // Aproxima alvo para 3 golpes diretos e valida Esmagamento Rúnico (atordoamento + onda)
    stunnedMob.stunTimer = 0;
    stunnedMob.x = theronEngine.player.x + 70;
    const neighborMob = makeEnemy(9102, {
      x: theronEngine.player.x + 115,
      y: theronEngine.player.y + 30,
      hp: 2000,
      maxHp: 2000,
    });
    theronEngine.enemies.push(neighborMob);

    for (let hit = 0; hit < 3; hit++) {
      theronEngine.player.attackTimer = 0;
      theronEngine.step(0.05, makeInput({ basicAttack: true }));
    }
    expect(stunnedMob.stunTimer).toBeGreaterThan(0);
    expect(neighborMob.hp).toBeLessThan(2000);

    // Convocação Suprema (Ultimate): ativa dragonFrenzyTimer = 6.0s e expõe frenzySec no HUD
    theronEngine.ultimateCharge = 100;
    theronEngine.step(0.02, makeInput({ castSkillIndex: 4 }));
    const theronHud = theronEngine.getHudSnapshot();
    expect(theronEngine.dragonFrenzyTimer).toBeGreaterThan(5.5);
    expect(theronHud.companion?.frenzySec).toBeGreaterThan(5.5);

    // 3. Verifica todas as 7 atmosferas 3D de capítulos (cap_1..cap_7) e fissuras de obsidiana em cap_7
    const chapters: CampaignChapterId[] = [
      'cap_1',
      'cap_2',
      'cap_3',
      'cap_4',
      'cap_5',
      'cap_6',
      'cap_7',
    ];
    for (const ch of chapters) {
      expect(CHAPTER_ATMOSPHERE_BY_ID[ch]).toBeDefined();
      const resolved = resolveBiomePaletteForScene('deep_dungeon', ch);
      expect(resolved.chapterId).toBe(ch);
      expect(resolved.fogDensity).toBeGreaterThan(0.01);
      expect(resolved.keyLightIntensity).toBeGreaterThan(2.0);
    }
    expect(resolveBiomePaletteForScene('frozen_valley', 'cap_3').particleDriftMode).toBe('snow');
    const azrakScene = resolveBiomePaletteForScene('deep_dungeon', 'cap_7');
    expect(azrakScene.fissureGain).toBeGreaterThan(1.3);
    expect(azrakScene.crackGlow).toBe('#f43f5e');
  });
});
