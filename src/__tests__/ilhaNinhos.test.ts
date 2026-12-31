import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  collectIlhaIgnarAsh,
  completeIlhaIgnarExplore,
  completeIlhaIgnarMemory,
  depositIlhaIgnarEssence,
  getIlhaIgnarProgress,
  ILHA_IGNAR_ENEMIES,
  ILHA_IGNAR_MATERIAL_ID,
  ILHA_IGNAR_SKIN_ID,
  ilhaEnemyStats,
  registerIlhaIgnarKill,
} from '../data/ilhaNinhos';
import { createDefaultProfessionState } from '../data/professions';
import { getUnlockedTitleIds } from '../data/progression';
import { mergeProfileAchievements } from '../services/profileMerge';
import type { PlayerProfile } from '../types/game';

function baseProfile(): PlayerProfile {
  return {
    claimedAchievements: [],
    accountLevel: 10,
    professions: createDefaultProfessionState(),
  } as unknown as PlayerProfile;
}

function playToDeposit(profile: PlayerProfile): PlayerProfile {
  let p = completeIlhaIgnarExplore(profile);
  for (let i = 0; i < 6; i += 1) p = registerIlhaIgnarKill(p);
  for (let i = 0; i < 5; i += 1) {
    const r = collectIlhaIgnarAsh(p, '2026-12-30');
    expect(r.ok).toBe(true);
    p = r.profile;
  }
  return completeIlhaIgnarMemory(p);
}

describe('Ilha dos Cinco Ninhos Vazios — piloto Ignar', () => {
  it('objetivos avançam em sequência e salvam por etapa', () => {
    let p = baseProfile();
    expect(getIlhaIgnarProgress(p).objective).toBe('explorar');
    p = completeIlhaIgnarExplore(p);
    expect(getIlhaIgnarProgress(p).objective).toBe('lutar');
    for (let i = 0; i < 6; i += 1) p = registerIlhaIgnarKill(p);
    expect(getIlhaIgnarProgress(p)).toMatchObject({ objective: 'coletar', kills: 6 });
    // Abate extra não passa do alvo nem duplica flag.
    expect(registerIlhaIgnarKill(p)).toBe(p);
  });

  it('coleta conta nos 30 gathers/dia e soma material sem ouro novo', () => {
    const p = playToDeposit(baseProfile());
    expect(p.professions?.daily.gathers).toBe(5);
    expect(p.professions?.materials[ILHA_IGNAR_MATERIAL_ID]).toBe(5);
    expect(getIlhaIgnarProgress(p)).toMatchObject({
      objective: 'depositar',
      hasEssence: true,
    });
  });

  it('teto diário de coleta bloqueia sem perder progresso', () => {
    let p = completeIlhaIgnarExplore(baseProfile());
    for (let i = 0; i < 6; i += 1) p = registerIlhaIgnarKill(p);
    p = {
      ...p,
      professions: {
        ...createDefaultProfessionState(),
        daily: {
          date: '2026-12-30',
          gathers: 30,
          crafts: 0,
          directSellGold: 0,
          listingsCreated: 0,
        },
      },
    };
    const r = collectIlhaIgnarAsh(p, '2026-12-30');
    expect(r.ok).toBe(false);
    expect(getIlhaIgnarProgress(r.profile).collected).toBe(0);
  });

  it('depósito entrega título/skin/material uma única vez (idempotente)', () => {
    const ready = playToDeposit(baseProfile());
    const first = depositIlhaIgnarEssence(ready);
    expect(first.granted).toBe(true);
    expect(first.profile.skins?.ownedDragonSkinIds).toContain(ILHA_IGNAR_SKIN_ID);
    expect(first.profile.professions?.materials[ILHA_IGNAR_MATERIAL_ID]).toBe(8);
    expect(getUnlockedTitleIds(first.profile)).toContain('guardiao_da_cinza');
    expect(getIlhaIgnarProgress(first.profile).completed).toBe(true);

    const second = depositIlhaIgnarEssence(first.profile);
    expect(second.granted).toBe(false);
    expect(second.profile.professions?.materials[ILHA_IGNAR_MATERIAL_ID]).toBe(8);
    expect(
      second.profile.skins?.ownedDragonSkinIds.filter((id) => id === ILHA_IGNAR_SKIN_ID)
    ).toHaveLength(1);
  });

  it('merge aparelho atrasado x nuvem nova nunca perde a ilha', () => {
    const done = depositIlhaIgnarEssence(playToDeposit(baseProfile())).profile;
    const stale = baseProfile();
    const merged = mergeProfileAchievements(
      stale as Partial<PlayerProfile>,
      done as Partial<PlayerProfile>
    ) as PlayerProfile;
    expect(getIlhaIgnarProgress(merged).completed).toBe(true);
    expect(merged.skins?.ownedDragonSkinIds).toContain(ILHA_IGNAR_SKIN_ID);
    const mergedBack = mergeProfileAchievements(
      done as Partial<PlayerProfile>,
      stale as Partial<PlayerProfile>
    ) as PlayerProfile;
    expect(getIlhaIgnarProgress(mergedBack).completed).toBe(true);
  });

  it('inimigo escala com o nível do jogador (iniciante e veterano)', () => {
    const golem = ILHA_IGNAR_ENEMIES.find((e) => e.id === 'golem_lava')!;
    const low = ilhaEnemyStats(golem, 1);
    const high = ilhaEnemyStats(golem, 40);
    expect(low.level).toBe(1);
    expect(high.level).toBe(40);
    expect(high.maxHp).toBeGreaterThan(low.maxHp);
    expect(high.damage).toBeGreaterThan(low.damage);
  });

  it('nenhuma chave nova no perfil: progresso vive em campos existentes', () => {
    const done = depositIlhaIgnarEssence(playToDeposit(baseProfile())).profile;
    const allowed = new Set([
      'claimedAchievements',
      'accountLevel',
      'professions',
      'skins',
    ]);
    for (const key of Object.keys(done)) expect(allowed.has(key)).toBe(true);
  });

  it('atalho no Diário e visita livre pós-conclusão sem duplicar recompensa', () => {
    const journal = readFileSync(new URL('../components/AdventureJournalScreen.tsx', import.meta.url), 'utf8');
    const ilha = readFileSync(new URL('../components/IlhaNinhosScreen.tsx', import.meta.url), 'utf8');
    expect(journal).toContain('Explorar região do Ignar');
    expect(journal).toContain('Em construção. O piloto da região do Ignar abre em breve.');
    expect(ilha).toContain('Epílogo da Temporada 2');
    expect(ilha).toContain('SÓ O DRAGÃO');
    expect(ilha).toContain('Dragão ataca');
    expect(ilha).toContain('startExpedition');
    // Visita livre é estado local: não chama depósito/coleta/abate.
    const revisit = ilha.slice(ilha.indexOf(') : expedition ? ('));
    expect(revisit).not.toContain('depositIlhaIgnarEssence');
    expect(revisit).not.toContain('collectIlhaIgnarAsh');
    expect(revisit).not.toContain('registerIlhaIgnarKill');
  });
});
