import { describe, expect, it } from 'vitest';
import {
  LOGIN_CALENDAR_REWARDS,
  LOGIN_CALENDAR_TITLE_ID,
  applyLoginCalendarClaim,
  buildLoginCalendar,
  normalizeDailyObjectiveState,
} from '../data/strategyPhaseOne';
import { getUnlockedTitleIds } from '../data/progression';
import { createDefaultProfile } from '../services/storage';
import { mergeProfileAchievements } from '../services/profileMerge';

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date('2026-12-28T12:00:00').getTime();

describe('Calendário de login de 7 dias — O Despertar do Ovo', () => {
  it('prêmio fixo e visível desde o dia 1, 7 dias em ordem, título no dia 7', () => {
    expect(LOGIN_CALENDAR_REWARDS.map((r) => r.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const reward of LOGIN_CALENDAR_REWARDS) {
      expect(reward.label.length).toBeGreaterThan(0);
      expect(reward.story.length).toBeGreaterThan(0);
    }
    expect(LOGIN_CALENDAR_REWARDS[6].titleId).toBe(LOGIN_CALENDAR_TITLE_ID);
    // Adaptado ao jogo real: profissões, Ampulheta do ovo e XP do Passe.
    expect(LOGIN_CALENDAR_REWARDS[0].materials.minerio_sombrio).toBe(6);
    expect(LOGIN_CALENDAR_REWARDS[1].materials.erva_lunar).toBe(6);
    expect(LOGIN_CALENDAR_REWARDS[2].materials.couro_dragao).toBe(6);
    expect(LOGIN_CALENDAR_REWARDS[3].hourglasses).toBe(1);
    expect(LOGIN_CALENDAR_REWARDS[5].battlePassXp).toBe(100);
  });

  it('conta dias jogados, não consecutivos: faltar não zera nem pune', () => {
    let profile = createDefaultProfile();
    expect(buildLoginCalendar(profile, T0).canClaimToday).toBe(true);
    profile = applyLoginCalendarClaim(profile, 1, T0);
    expect(profile.dailyObjective?.loginCalendar?.claimedDays).toBe(1);
    expect(profile.professions?.materials.minerio_sombrio).toBe(6);
    // Mesmo dia real: não resgata o dia 2.
    expect(buildLoginCalendar(profile, T0 + 60_000).canClaimToday).toBe(false);
    expect(applyLoginCalendarClaim(profile, 2, T0 + 60_000)).toBe(profile);
    // Voltou 10 dias depois: o dia 2 continua esperando, sem punição.
    const later = T0 + 10 * DAY;
    const status = buildLoginCalendar(profile, later);
    expect(status.nextDay).toBe(2);
    expect(status.canClaimToday).toBe(true);
    profile = applyLoginCalendarClaim(profile, 2, later);
    expect(profile.dailyObjective?.loginCalendar?.claimedDays).toBe(2);
    expect(profile.professions?.materials.erva_lunar).toBe(6);
  });

  it('não pula dia nem duplica resgate', () => {
    const profile = createDefaultProfile();
    expect(applyLoginCalendarClaim(profile, 3, T0)).toBe(profile);
    const claimed = applyLoginCalendarClaim(profile, 1, T0);
    expect(applyLoginCalendarClaim(claimed, 1, T0 + DAY)).toBe(claimed);
  });

  it('dia 7 concede o título Guardião do Primeiro Sopro e Ampulhetas', () => {
    let profile = createDefaultProfile();
    for (let day = 1; day <= 7; day += 1) {
      profile = applyLoginCalendarClaim(profile, day, T0 + (day - 1) * DAY);
    }
    const status = buildLoginCalendar(profile, T0 + 30 * DAY);
    expect(status.completed).toBe(true);
    expect(status.canClaimToday).toBe(false);
    expect(profile.equippedTitleId).toBe(LOGIN_CALENDAR_TITLE_ID);
    expect(getUnlockedTitleIds(profile)).toContain(LOGIN_CALENDAR_TITLE_ID);
    // Dia 4 (1) + Dia 7 (2) = 3 Ampulhetas Astrais na mochila.
    expect(profile.economy?.bag.drg_accel_hourglass).toBe(3);
  });

  it('calendário vive dentro do dailyObjective: nenhuma chave nova no perfil', () => {
    const profile = applyLoginCalendarClaim(createDefaultProfile(), 1, T0);
    expect('loginCalendar' in profile).toBe(false);
    expect(profile.dailyObjective?.loginCalendar?.claimedDays).toBe(1);
    // Virada de dia dos contratos não apaga o calendário.
    const normalized = normalizeDailyObjectiveState(
      profile.dailyObjective,
      T0 + 5 * DAY
    );
    expect(normalized.loginCalendar?.claimedDays).toBe(1);
  });

  it('mescla aparelho/nuvem só avança o calendário (conquista preservada)', () => {
    const ahead = applyLoginCalendarClaim(
      applyLoginCalendarClaim(createDefaultProfile(), 1, T0),
      2,
      T0 + DAY
    );
    const behind = createDefaultProfile();
    const merged = mergeProfileAchievements(behind, ahead);
    expect(merged.dailyObjective?.loginCalendar?.claimedDays).toBe(2);
    const mergedBack = mergeProfileAchievements(ahead, behind);
    expect(mergedBack.dailyObjective?.loginCalendar?.claimedDays).toBe(2);
  });
});
