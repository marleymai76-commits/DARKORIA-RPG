import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BATTLE_PASS_TIERS,
  claimPendingBattlePassLocally,
  createDefaultBattlePassState,
} from '../data/battlePass';
import {
  DRAGON_SKINS,
  HERO_SKINS,
  equipDragonSkin,
  equipHeroSkin,
  getEquippedDragonSkin,
  getEquippedHeroSkin,
  grantContractPoints,
  heroSkinsFor,
  mergeSkinCollections,
  normalizeSkinCollection,
  skinCollectionOf,
} from '../data/skins';
import { createDefaultPremiumPlayerState } from '../data/premiumEconomy';
import {
  advanceDailyObjective,
  advanceProfessionObjective,
  createDefaultDailyObjectiveState,
} from '../data/strategyPhaseOne';
import { applySkinTintToModel } from '../game/three/skinTint3d';
import {
  createDefaultProfile,
  getCombinedHeroCombatStats,
  normalizeProfile,
} from '../services/storage';
import type { HeroId, MatchResult } from '../types/game';

const HERO_IDS: HeroId[] = ['kael', 'lunara', 'morvan', 'ryker', 'theron'];

function matchResult(): MatchResult {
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
  };
}

describe('Skins + Passe de Batalha — catálogo', () => {
  it('tem 4 skins por herói (20) e 2 por dragão (10) + 1 da Ilha (Ignar), com temas casados e coleção Juramentos Quebrados', () => {
    expect(HERO_SKINS).toHaveLength(20);
    for (const heroId of HERO_IDS) {
      expect(heroSkinsFor(heroId)).toHaveLength(4);
    }
    expect(DRAGON_SKINS).toHaveLength(11);
    expect(
      DRAGON_SKINS.find((s) => s.id === 'dskin_ignar_cinza_viva')?.collection
    ).toBe('Cinco Ninhos Vazios');
    // Temas casados herói + dragão
    expect(HERO_SKINS.find((s) => s.id === 'skin_kael_magma')?.theme).toBe('Magma');
    expect(DRAGON_SKINS.find((s) => s.id === 'dskin_ignar_magma')?.theme).toBe('Magma');
    expect(HERO_SKINS.find((s) => s.id === 'skin_lunara_gelo')?.theme).toBe('Gelo');
    expect(DRAGON_SKINS.find((s) => s.id === 'dskin_glacius_gelo')?.theme).toBe('Gelo');
    // Toda skin explica como ganhar
    for (const skin of [...HERO_SKINS, ...DRAGON_SKINS]) {
      expect(skin.howToEarn.length).toBeGreaterThan(10);
    }
  });

  it('skin é só visual: nenhum campo de poder no catálogo', () => {
    const forbidden = [
      'damage',
      'hp',
      'health',
      'armor',
      'defense',
      'crit',
      'speed',
      'power',
      'stats',
      'bonus',
      'multiplier',
    ];
    for (const skin of [...HERO_SKINS, ...DRAGON_SKINS]) {
      for (const key of Object.keys(skin)) {
        expect(forbidden).not.toContain(key.toLowerCase());
      }
    }
  });

  it('equipar skin não muda atributo, moeda nem equipamento', () => {
    const base = createDefaultProfile();
    const withPoints = grantContractPoints(base, 100).profile;
    const before = getCombinedHeroCombatStats(withPoints, 'kael');
    const equipped = equipHeroSkin(withPoints, 'kael', 'skin_kael_magma');
    expect(getEquippedHeroSkin(equipped, 'kael')?.id).toBe('skin_kael_magma');
    expect(getCombinedHeroCombatStats(equipped, 'kael')).toEqual(before);
    expect(equipped.coins).toBe(withPoints.coins);
    expect(equipped.crystals).toBe(withPoints.crystals);
    expect(equipped.equipped).toEqual(withPoints.equipped);
    expect(equipped.heroLevels).toEqual(withPoints.heroLevels);
  });

  it('não equipa skin que não ganhou nem skin de outro herói/dragão', () => {
    const base = createDefaultProfile();
    expect(equipHeroSkin(base, 'kael', 'skin_kael_magma')).toBe(base);
    const withPoints = grantContractPoints(base, 100).profile;
    expect(equipHeroSkin(withPoints, 'lunara', 'skin_kael_magma')).toBe(withPoints);
    expect(equipDragonSkin(withPoints, 'ignar', 'dskin_ignar_magma')).toBe(withPoints);
  });
});

describe('Skins + Passe — como ganha jogando', () => {
  it('100 pontos de contratos liberam 1 skin de cada herói', () => {
    const base = createDefaultProfile();
    const partial = grantContractPoints(base, 70);
    expect(partial.newHeroSkinIds).toHaveLength(0);
    const full = grantContractPoints(partial.profile, 30);
    expect(full.newHeroSkinIds.sort()).toEqual(
      [
        'skin_kael_magma',
        'skin_lunara_gelo',
        'skin_morvan_nevoa',
        'skin_ryker_veneno',
        'skin_theron_amanhecer',
      ].sort()
    );
    expect(skinCollectionOf(full.profile).contractPointsLifetime).toBe(100);
  });

  it('Objetivo do dia dá XP do passe e pontos de skin sem trabalho extra', () => {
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
    // 100 pontos novos = 200 XP do passe (sobe do nível 1) + skins
    expect(advanced.battlePass?.level).toBeGreaterThan(1);
    expect(skinCollectionOf(advanced).contractPointsLifetime).toBe(100);
    expect(skinCollectionOf(advanced).ownedHeroSkinIds).toContain('skin_lunara_gelo');
    // Repetir a mesma partida não dá ponto/XP de contrato de novo
    const again = advanceDailyObjective(advanced, matchResult(), now);
    expect(skinCollectionOf(again).contractPointsLifetime).toBe(100);
  });

  it('trilha grátis tem ouro, cristais, material e cuidado do ovo -12h', () => {
    const free = BATTLE_PASS_TIERS.map((t) => t.free);
    expect(free.some((r) => r.kind === 'coins')).toBe(true);
    expect(free.some((r) => r.kind === 'crystals')).toBe(true);
    expect(free.some((r) => r.bagItemId === 'spc_enchant_stone')).toBe(true);
    const eggCare = free.find((r) => r.bagItemId === 'drg_accel_hourglass');
    expect(eggCare?.label).toContain('-12h');
    // Skins também na trilha grátis
    expect(free.some((r) => r.heroSkinIds?.includes('skin_lunara_nocturne'))).toBe(true);
    expect(free.some((r) => r.dragonSkinIds?.includes('dskin_sylvara_aurora'))).toBe(true);
  });

  it('premium tem skin de herói + dragão combinando, emote e título', () => {
    const premium = BATTLE_PASS_TIERS.map((t) => t.premium);
    expect(premium.some((r) => r.dragonSkinIds?.includes('dskin_ignar_magma'))).toBe(true);
    expect(premium.some((r) => r.dragonSkinIds?.includes('dskin_glacius_gelo'))).toBe(true);
    expect(premium.some((r) => r.heroSkinIds?.includes('skin_kael_eclipse'))).toBe(true);
    expect(premium.some((r) => r.kind === 'emote' && r.emoteId)).toBe(true);
    expect(premium.some((r) => r.kind === 'title' && r.unlockTitleId)).toBe(true);
  });

  it('fim do passe (30 premium) é o conjunto raro Soberano que não volta', () => {
    const final = BATTLE_PASS_TIERS.find((t) => t.level === 30)?.premium;
    expect(final?.heroSkinIds).toHaveLength(5);
    expect(final?.dragonSkinIds).toEqual(['dskin_aetherion_soberano_t1']);
    expect(final?.subtitle).toContain('não voltam');
    for (const id of final?.heroSkinIds ?? []) {
      expect(HERO_SKINS.find((s) => s.id === id)?.seasonExclusive).toBe(true);
    }
  });

  it('resgate local concede skin uma vez só (sem duplicar)', () => {
    const base = createDefaultProfile();
    const profile = {
      ...base,
      battlePass: {
        ...createDefaultBattlePassState(),
        level: 12,
        isPremium: true,
        claimedFreeLevels: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        claimedPremiumLevels: [1, 2, 3, 4, 6, 7, 9, 10, 12],
      },
    };
    const claim = claimPendingBattlePassLocally(profile);
    const owned = skinCollectionOf(claim.nextProfile);
    // Nível 12 grátis (Lunara Lunar), 5 premium (Ignar Magma), 8 (Kael Eclipse), 11 (Glacius Gelo)
    expect(owned.ownedHeroSkinIds).toContain('skin_lunara_nocturne');
    expect(owned.ownedHeroSkinIds).toContain('skin_kael_eclipse');
    expect(owned.ownedDragonSkinIds).toContain('dskin_ignar_magma');
    expect(owned.ownedDragonSkinIds).toContain('dskin_glacius_gelo');
    const again = claimPendingBattlePassLocally(claim.nextProfile);
    expect(again.claimedCount).toBe(0);
    expect(skinCollectionOf(again.nextProfile).ownedHeroSkinIds).toEqual(
      owned.ownedHeroSkinIds
    );
  });

  it('quem já resgatou o nível antes desta atualização não perde a skin', () => {
    const collection = normalizeSkinCollection(undefined, {
      claimedFreeLevels: [12, 18, 25],
      claimedPremiumLevels: [5, 8, 30],
    });
    expect(collection.ownedHeroSkinIds).toContain('skin_lunara_nocturne');
    expect(collection.ownedHeroSkinIds).toContain('skin_ryker_crimson');
    expect(collection.ownedDragonSkinIds).toContain('dskin_sylvara_aurora');
    expect(collection.ownedDragonSkinIds).toContain('dskin_ignar_magma');
    expect(collection.ownedHeroSkinIds).toContain('skin_theron_soberano_t1');
  });

  it('skin premium antiga do Mercado continua valendo e equipada', () => {
    const base = createDefaultProfile();
    const premium = createDefaultPremiumPlayerState();
    const legacy = {
      ...base,
      premiumEconomy: {
        ...premium,
        ownedProductIds: ['skin_kael_eclipse'],
        equippedCosmetics: {
          ...premium.equippedCosmetics,
          heroSkins: { kael: 'skin_kael_eclipse' },
        },
      },
    };
    const normalized = normalizeProfile(legacy);
    expect(getEquippedHeroSkin(normalized, 'kael')?.id).toBe('skin_kael_eclipse');
  });

  it('coleção salva no perfil e merge local×nuvem não perde nada', () => {
    const base = createDefaultProfile();
    const withSkin = equipHeroSkin(
      grantContractPoints(base, 100).profile,
      'lunara',
      'skin_lunara_gelo'
    );
    const reloaded = normalizeProfile(JSON.parse(JSON.stringify(withSkin)));
    expect(getEquippedHeroSkin(reloaded, 'lunara')?.id).toBe('skin_lunara_gelo');
    const merged = mergeSkinCollections(withSkin.skins, {
      ownedDragonSkinIds: ['dskin_ignar_magma'],
      contractPointsLifetime: 40,
    });
    expect(merged.ownedHeroSkinIds).toContain('skin_lunara_gelo');
    expect(merged.ownedDragonSkinIds).toContain('dskin_ignar_magma');
    expect(merged.contractPointsLifetime).toBe(100);
    const dragonEquipped = equipDragonSkin(
      { ...withSkin, skins: merged },
      'ignar',
      'dskin_ignar_magma'
    );
    expect(getEquippedDragonSkin(dragonEquipped, 'ignar')?.id).toBe(
      'dskin_ignar_magma'
    );
  });
});

describe('Skins — aplicação visual de verdade', () => {
  it('tingimento 3D muda armadura/metal e poupa pele e olhos', () => {
    const root = new THREE.Group();
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.8,
      roughness: 0.4,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd1a488 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x050505 });
    const armor = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), armorMat);
    const face = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), skinMat);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), eyeMat);
    root.add(armor, face, eye);

    const tinted = applySkinTintToModel(root, {
      primaryColor: '#7C2D12',
      accentColor: '#F97316',
    });
    expect(tinted).toBe(1);
    const newArmor = armor.material as THREE.MeshStandardMaterial;
    expect(newArmor).not.toBe(armorMat); // clone: não polui o compartilhado
    expect(newArmor.color.getHex()).not.toBe(0x334155);
    expect(newArmor.emissive.getHex()).not.toBe(0x000000);
    expect(face.material).toBe(skinMat);
    expect(eye.material).toBe(eyeMat);
    // Reaplicar (GLB que chegou depois) não tinge duas vezes
    expect(
      applySkinTintToModel(root, {
        primaryColor: '#7C2D12',
        accentColor: '#F97316',
      })
    ).toBe(0);
  });

  it('lobby continua arte pintada com tingimento, sem 3D; batalha recebe a skin', () => {
    const read = (rel: string) =>
      fs.readFileSync(path.join(process.cwd(), rel), 'utf8');
    const lobbyArt = read('src/components/HomeLobbyArt.tsx');
    expect(lobbyArt).toContain('skinFilter');
    expect(lobbyArt).toContain('data-lobby-skin');
    const mainMenu = read('src/components/MainMenu.tsx');
    expect(mainMenu).toContain("onNavigate('skins')");
    expect(mainMenu).toContain('equippedSkin?.artFilter');
    const gameplay = read('src/components/GameplayScreen.tsx');
    expect(gameplay).toContain('heroSkinTint');
    expect(gameplay).toContain('dragonSkinTints');
    const scene = read('src/game/three/DarkoriaScene3D.ts');
    expect(scene).toContain('applySkinTintToModel(this.heroRig.root');
    expect(scene).toContain('applySkinTintToModel(this.companionRig.root');
    const skinsScreen = read('src/components/SkinsScreen.tsx');
    expect(skinsScreen).toContain('só visual, nunca poder');
    const bpScreen = read('src/components/BattlePassScreen.tsx');
    expect(bpScreen).toContain('Em breve');
    expect(bpScreen).toContain('Sem dinheiro real');
    expect(bpScreen).toContain('Objetivo do dia');
  });

  it('servidor concede e devolve a coleção nos resgates do passe', () => {
    const server = fs.readFileSync(path.join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).toContain('skins: prog.skins');
    expect(server).toContain('ownedHeroSkinIds');
    expect(server).toContain('normalizeSkinCollection(rawProg.skins');
  });
});
