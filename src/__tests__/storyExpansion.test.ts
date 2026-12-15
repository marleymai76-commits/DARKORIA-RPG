import { describe, expect, it } from 'vitest';
import {
  AZRAK_RUPTURE_ACTS,
  CHAPTER_NARRATIVES,
  CODEX_LORE_FRAGMENTS,
  HERO_ORIGIN_ARCS,
  REGIONAL_SIDE_QUESTS,
  claimHeroOriginStage,
  claimRegionalQuest,
  claimRuptureActStage,
  getLoreFragmentForCoords,
  unlockLoreFragment,
} from '../data/storyExpansion';
import { createDefaultProfile, normalizeProfile } from '../services/storage';

describe('Story Expansion (Quests, Hero Origins & Codex)', () => {
  it('contém 7 narrativas de capítulo, 15 missões regionais (3 por dragão) e 5 arcos de heróis (3 etapas)', () => {
    expect(Object.keys(CHAPTER_NARRATIVES)).toHaveLength(7);
    expect(REGIONAL_SIDE_QUESTS).toHaveLength(15);
    for (const d of ['ignar', 'glacius', 'sylvara', 'noxar', 'aetherion'] as const) {
      expect(REGIONAL_SIDE_QUESTS.filter((q) => q.dragonId === d)).toHaveLength(3);
    }
    expect(HERO_ORIGIN_ARCS).toHaveLength(5);
    for (const arc of HERO_ORIGIN_ARCS) {
      expect(arc.stages).toHaveLength(3);
    }
    expect(CODEX_LORE_FRAGMENTS.length).toBeGreaterThanOrEqual(15);
  });

  it('mantém compatibilidade total com saves antigos ao normalizar o perfil', () => {
    const legacy = createDefaultProfile();
    legacy.coins = 12345;
    legacy.crystals = 777;
    legacy.accountLevel = 22;
    delete legacy.campaign.regionalQuestsClaimed;
    delete legacy.campaign.heroOriginStagesClaimed;
    delete legacy.campaign.discoveredLoreIds;

    const normalized = normalizeProfile(legacy);
    expect(normalized.coins).toBe(12345);
    expect(normalized.crystals).toBe(777);
    expect(normalized.accountLevel).toBe(22);
    expect(normalized.campaign.regionalQuestsClaimed).toEqual([]);
    expect(normalized.campaign.heroOriginStagesClaimed).toEqual({});
    expect(normalized.campaign.discoveredLoreIds).toContain('lore_zaap_central');
  });

  it('concede recompensas reais de forma idempotente ao concluir contratos regionais e etapas de origem', () => {
    const base = createDefaultProfile();
    const startCoins = base.coins;
    const startCrystals = base.crystals;
    const startXp = base.accountXp;

    const q = REGIONAL_SIDE_QUESTS[0];
    const r1 = claimRegionalQuest(base, q.id);
    expect(r1.claimed).toBe(true);
    expect(r1.profile.coins).toBe(startCoins + q.rewards.coins);
    expect(r1.profile.crystals).toBe(startCrystals + q.rewards.crystals);
    expect(r1.profile.accountXp).toBe(startXp + q.rewards.xp);

    // Duplicate claim ignored
    const rDup = claimRegionalQuest(r1.profile, q.id);
    expect(rDup.claimed).toBe(false);
    expect(rDup.profile.coins).toBe(r1.profile.coins);

    // Sequential Hero Origin arc stages
    const s0 = claimHeroOriginStage(r1.profile, 'kael', 0);
    expect(s0.claimed).toBe(true);
    expect(s0.masteryUnlocked).toBe(false);
    // Skipping stage 1 -> 2 must be blocked
    const skip = claimHeroOriginStage(s0.profile, 'kael', 2);
    expect(skip.claimed).toBe(false);
    const s1 = claimHeroOriginStage(s0.profile, 'kael', 1);
    const s2 = claimHeroOriginStage(s1.profile, 'kael', 2);
    expect(s2.claimed).toBe(true);
    expect(s2.masteryUnlocked).toBe(true);
  });

  it('desbloqueia fragmentos de lore ao explorar coordenadas da grade 7x7 sem duplicar registros', () => {
    const base = createDefaultProfile();
    const frag = getLoreFragmentForCoords({ x: 2, y: -1 });
    expect(frag).not.toBeNull();
    const u1 = unlockLoreFragment(base, frag!.id);
    expect(u1.unlocked).toBe(true);
    expect(u1.profile.campaign.discoveredLoreIds).toContain(frag!.id);

    const u2 = unlockLoreFragment(u1.profile, frag!.id);
    expect(u2.unlocked).toBe(false);
  });

  it('implementa o Arco da Ruptura de Azrak completo com 5 atos, 3 etapas sequenciais e recompensas reais', () => {
    expect(AZRAK_RUPTURE_ACTS).toHaveLength(5);
    for (const act of AZRAK_RUPTURE_ACTS) {
      expect(act.stages).toHaveLength(3);
      expect(act.prologue.length).toBeGreaterThan(10);
      expect(act.preBossDialogue.length).toBeGreaterThan(5);
      expect(act.postBossDialogue.length).toBeGreaterThan(5);
    }

    const base = createDefaultProfile();
    const startFragments = base.campaign.ancestralFragments ?? 0;

    // Cannot skip directly to boss stage
    const skip = claimRuptureActStage(base, 'ato_1', 2);
    expect(skip.claimed).toBe(false);

    const s0 = claimRuptureActStage(base, 'ato_1', 0);
    const s1 = claimRuptureActStage(s0.profile, 'ato_1', 1);
    const s2 = claimRuptureActStage(s1.profile, 'ato_1', 2);
    expect(s2.claimed).toBe(true);
    expect(s2.actCompleted).toBe(true);
    expect(s2.profile.campaign.ancestralFragments).toBe(startFragments + 4);
    expect(s2.profile.campaign.discoveredLoreIds).toContain('lore_ignar_crater');
    expect(s2.profile.coins).toBe(base.coins + 2000);
  });
});
