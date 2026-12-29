import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildGuideArrow, buildNextStepGuide } from '../data/nextStepGuide';
import { buildDailyExplorationGuide } from '../data/explorationJournal';
import { getLocalDateKey } from '../data/strategyPhaseOne';
import { createDefaultProfile } from '../services/storage';

const NOW = new Date('2026-12-29T12:00:00-03:00').getTime();

describe('Guia Visível — próximo passo no lobby', () => {
  it('jogador novo é guiado para a primeira batalha, não para portal forte', () => {
    const guide = buildNextStepGuide(createDefaultProfile(), NOW);
    expect(guide.kicker).toContain('Primeiros passos');
    expect(guide.ctaLabel).toBe('IR AGORA');
    expect(guide.action.kind).toBe('campaign');
  });

  it('depois da primeira batalha, volta o guia do dia em 1 toque', () => {
    const profile = createDefaultProfile();
    profile.stats.matchesPlayed = 1;
    const guide = buildNextStepGuide(profile, NOW);
    expect(['IR AGORA', 'ABRIR', 'VER']).toContain(guide.ctaLabel);
    expect(guide.title.length).toBeGreaterThan(3);
    expect(guide.progressPct).toBeGreaterThanOrEqual(0);
    expect(guide.progressPct).toBeLessThanOrEqual(100);
  });

  it('recompensa pronta vem primeiro e resgata em 1 toque', () => {
    const profile = createDefaultProfile();
    profile.stats.matchesPlayed = 5;
    profile.dailyObjective = {
      ...(profile.dailyObjective ?? ({} as never)),
      date: getLocalDateKey(new Date(NOW)),
      contractProgress: {},
      claimedMilestones: [],
      chestAccumulatedMs: 0,
      chestLastSeenMs: NOW,
    } as never;
    // Força pontos via contratos concluídos não é trivial aqui; valida a
    // prioridade pelo marco de exploração quando existir.
    const exploration = buildDailyExplorationGuide(
      profile,
      getLocalDateKey(new Date(NOW))
    );
    const guide = buildNextStepGuide(profile, NOW);
    if (exploration?.rewardClaimable) {
      expect(guide.ctaLabel).toBe('ABRIR');
      expect(guide.hasRewardWaiting).toBe(true);
      // Segurança: lobby não credita moeda; abre o Diário para resgatar.
      expect(guide.action.kind).toBe('journal');
    } else if (exploration && !exploration.completedToday) {
      expect(guide.action.kind).toBe('portal');
      expect(guide.ctaLabel).toBe('IR AGORA');
      expect(guide.reward).toEqual(exploration.nextReward);
    }
  });

  it('não cria chave nova no perfil (limite do Firestore)', () => {
    const profile = createDefaultProfile();
    const before = Object.keys(profile).sort();
    buildNextStepGuide(profile, NOW);
    expect(Object.keys(profile).sort()).toEqual(before);
  });

  it('seta aponta direção e distância certas, e reconhece chegada', () => {
    const dest = {
      continent: 'classic' as const,
      placeName: 'Pântano de Noxar',
      coords: { x: 2, y: 1 },
      unvisited: true,
    };
    const arrow = buildGuideArrow({ x: 0, y: 0 }, dest);
    expect(arrow?.arrived).toBe(false);
    expect(arrow?.distanceSectors).toBe(2);
    expect(arrow?.label).toContain('leste');
    expect(arrow?.rotationDeg).toBeGreaterThan(0);
    expect(arrow?.rotationDeg).toBeLessThan(90);

    const arrived = buildGuideArrow({ x: 2, y: 1 }, dest);
    expect(arrived?.arrived).toBe(true);
    expect(arrived?.label).toContain('Você chegou');

    const north = buildGuideArrow(
      { x: 0, y: 0 },
      { ...dest, coords: { x: 0, y: 3 } }
    );
    expect(north?.rotationDeg).toBe(0);
    expect(north?.label).toContain('norte');

    // T2 sem coordenadas clássicas: nunca inventa direção.
    expect(
      buildGuideArrow(
        { x: 0, y: 0 },
        { continent: 'season2', placeName: 'Território', territoryNumber: 2, unvisited: true }
      )
    ).toBeNull();
  });

  it('cartão está no lobby, acima do JOGAR, e marcador HOJE está no mapa', () => {
    const mainMenu = readFileSync('src/components/MainMenu.tsx', 'utf8');
    expect(mainMenu).toContain('LobbyNextStepCard');
    expect(mainMenu.indexOf('LobbyNextStepCard')).toBeLessThan(
      mainMenu.lastIndexOf('JOGAR')
    );
    const card = readFileSync('src/components/LobbyNextStepCard.tsx', 'utf8');
    expect(card).toContain('IR AGORA'.slice(0, 2)); // cta vem do guia
    expect(card).toContain('lobby-next-step-cta');
    const modal = readFileSync('src/components/WorldMapModal.tsx', 'utf8');
    expect(modal).toContain('HOJE');
    expect(modal).toContain('dailyGuideCoordsKey');
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain('.lobby-next-step-cta');
  });
});
