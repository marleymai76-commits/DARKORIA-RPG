import type { PlayerProfile } from '../types/game';
import {
  buildDailyExplorationGuide,
  buildExplorationJournal,
  type ExplorationDestination,
} from './explorationJournal';
import {
  buildDailyObjective,
  buildDragonJourney,
  dailyObjectiveMilestoneReward,
  getLocalDateKey,
} from './strategyPhaseOne';

/**
 * Guia Visível — o "próximo passo" sempre na tela principal.
 *
 * Técnica adaptada dos concorrentes (sem copiar visual): quest tracker no
 * lobby/HUD (Diablo Immortal, Albion Journal Tracker), recomendações
 * prioritárias (Genshin Adventurer Handbook Guide) e recompensa visível
 * antes de ir (Mythic Heroes). O guia que vivia dentro de Missões passa a
 * ser visto em 3 segundos, sem abrir menu, com um toque para agir.
 *
 * Sem chave nova no perfil e sem tocar economia/save: tudo é derivado do
 * que já existe (objetivo do dia, Diário, jornada). Conquista nunca volta.
 */
export type NextStepAction =
  | { kind: 'portal'; destination: ExplorationDestination }
  | { kind: 'missions' }
  | { kind: 'journal' }
  | { kind: 'campaign' };

export interface NextStepGuide {
  /** Rótulo curto do cartão: "Recompensa pronta", "Hoje", "Próximo passo". */
  kicker: string;
  /** Instrução curta (regra mobile: poucas palavras, verbo primeiro). */
  title: string;
  detail: string;
  /** Texto do botão de ação: IR AGORA / RESGATAR / VER. */
  ctaLabel: string;
  action: NextStepAction;
  /** Recompensa visível antes de ir (ouro/cristais), quando existe. */
  reward: { coins: number; crystals: number } | null;
  /** Progresso 0..100 para a barrinha do cartão. */
  progressPct: number;
  progressLabel: string;
  /** Prêmio esperando: ponto vermelho pulsante no cartão. */
  hasRewardWaiting: boolean;
  levelWarning: boolean;
  recommendedLevel: number | null;
}

export function buildNextStepGuide(
  profile: PlayerProfile,
  nowMs: number = Date.now()
): NextStepGuide {
  const objective = buildDailyObjective(profile, nowMs);
  const dateKey = getLocalDateKey(new Date(nowMs));
  const exploration = buildDailyExplorationGuide(profile, dateKey);

  // 0) Jogador novo: primeira batalha antes de qualquer portal.
  // Tutorial curto e honesto — um passo de cada vez, sem menu caçado.
  if ((profile.stats?.matchesPlayed ?? 0) === 0) {
    return {
      kicker: 'Primeiros passos · 1 de 3',
      title: 'Faça sua primeira batalha na Campanha',
      detail:
        'Toque em IR AGORA, escolha a primeira fase e vença. Depois o guia mostra como achar o ovo do seu dragão.',
      ctaLabel: 'IR AGORA',
      action: { kind: 'campaign' },
      reward: null,
      progressPct: 0,
      progressLabel: 'Começando a jornada',
      hasRewardWaiting: false,
      levelWarning: false,
      recommendedLevel: null,
    };
  }

  // 1) Recompensa pronta vem primeiro (Albion/Genshin: avisar e resgatar
  //    em 1 toque, sem caçar menu).
  const dailyMilestone = objective.claimableMilestones[0];
  if (dailyMilestone !== undefined) {
    const reward = dailyObjectiveMilestoneReward(dailyMilestone);
    return {
      kicker: 'Recompensa pronta',
      title: `Resgate o marco de ${dailyMilestone} pontos`,
      detail: `Objetivo do dia em ${objective.points}/100. Toque para resgatar em Missões.`,
      ctaLabel: 'ABRIR',
      action: { kind: 'missions' },
      reward: { coins: reward.coins, crystals: reward.crystals },
      progressPct: objective.points,
      progressLabel: `${objective.points}/100 pontos de hoje`,
      hasRewardWaiting: true,
      levelWarning: false,
      recommendedLevel: null,
    };
  }
  if (objective.chest.full) {
    return {
      kicker: 'Recompensa pronta',
      title: 'Abra o Baú do Dragão',
      detail: 'O baú acumulou o máximo offline. Toque para abrir em Missões.',
      ctaLabel: 'ABRIR',
      action: { kind: 'missions' },
      reward: null,
      progressPct: 100,
      progressLabel: 'Baú cheio',
      hasRewardWaiting: true,
      levelWarning: false,
      recommendedLevel: null,
    };
  }
  if (exploration?.rewardClaimable && exploration.nextMilestone !== null) {
    return {
      kicker: 'Recompensa pronta',
      title: `Resgate ${exploration.nextMilestone}% de ${exploration.mapName}`,
      detail: `Diário de Exploração em ${exploration.mapPct}% nesta região.`,
      ctaLabel: 'ABRIR',
      action: { kind: 'journal' },
      reward: exploration.nextReward,
      progressPct: exploration.mapPct,
      progressLabel: `${exploration.mapPct}% em ${exploration.mapName}`,
      hasRewardWaiting: true,
      levelWarning: false,
      recommendedLevel: null,
    };
  }

  // 2) Lugar novo do dia com portal direto (Diablo: tocar e ir; sem
  //    pathfinding, o portal é o atalho honesto).
  if (exploration && !exploration.completedToday) {
    const missing = exploration.discoveriesToNextMilestone;
    return {
      kicker: 'Hoje · lugar novo',
      title: exploration.title,
      detail:
        `${exploration.mapName} · ${exploration.mapPct}% no Diário` +
        (missing !== null && missing > 0
          ? ` · faltam ${missing} descoberta(s) para o próximo prêmio`
          : '') +
        (exploration.levelWarning
          ? ` · região forte: nível ${exploration.recommendedLevel}+ recomendado`
          : ''),
      ctaLabel: 'IR AGORA',
      action: { kind: 'portal', destination: exploration.destination },
      reward: exploration.nextReward,
      progressPct: exploration.mapPct,
      progressLabel: `${exploration.mapPct}% explorado aqui`,
      hasRewardWaiting: false,
      levelWarning: exploration.levelWarning,
      recommendedLevel: exploration.recommendedLevel,
    };
  }

  // 3) Contrato do dia incompleto: aponta o primeiro que falta.
  const pendingContract = objective.contracts.find((c) => !c.done);
  if (pendingContract) {
    return {
      kicker: 'Hoje · contrato da cidade',
      title: pendingContract.title,
      detail: `${pendingContract.city} · ${pendingContract.progress}/${pendingContract.target} · vale ${pendingContract.points} pontos`,
      ctaLabel: 'VER',
      action: { kind: 'missions' },
      reward: null,
      progressPct: objective.points,
      progressLabel: `${objective.points}/100 pontos de hoje`,
      hasRewardWaiting: false,
      levelWarning: false,
      recommendedLevel: null,
    };
  }

  // 4) Jornada do dragão: o coração do jogo como próximo passo.
  const journey = buildDragonJourney(profile, nowMs);
  const journal = buildExplorationJournal(profile);
  return {
    kicker: 'Próximo passo',
    title: journey.currentStep.title,
    detail: `${journey.headline} · ${journal.overallPct}% do mundo explorado`,
    ctaLabel: 'VER',
    action: { kind: 'journal' },
    reward: null,
    progressPct: journey.pct,
    progressLabel: `${journey.pct}% da jornada do dragão`,
    hasRewardWaiting: false,
    levelWarning: false,
    recommendedLevel: null,
  };
}

/**
 * Seta do guia dentro do mundo: direção e distância (em setores) do setor
 * atual até o destino clássico do dia. Null quando não se aplica (T2 ou
 * sem coordenadas) — nunca inventa direção.
 */
export interface GuideArrow {
  /** Graus CSS para girar a seta (0 = norte/cima, sentido horário). */
  rotationDeg: number;
  distanceSectors: number;
  arrived: boolean;
  label: string;
}

export function buildGuideArrow(
  current: { x: number; y: number } | null | undefined,
  destination: ExplorationDestination | null | undefined
): GuideArrow | null {
  if (!current || !destination || destination.continent !== 'classic') {
    return null;
  }
  const target = destination.coords;
  if (!target) return null;
  const dx = target.x - current.x;
  const dy = target.y - current.y;
  const distanceSectors = Math.max(Math.abs(dx), Math.abs(dy));
  if (distanceSectors === 0) {
    return {
      rotationDeg: 0,
      distanceSectors: 0,
      arrived: true,
      label: `Você chegou: explore ${destination.placeName}`,
    };
  }
  // Convenção do mapa (worldMap.ts): norte = y+1. Mesma conta da bússola
  // de missão existente (worldQuestsAndEvents): 0=N, 90=L, 180=S, 270=O.
  const rotationDeg = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
  const compass =
    Math.abs(dx) > Math.abs(dy)
      ? dx > 0
        ? 'leste'
        : 'oeste'
      : dy > 0
        ? 'norte'
        : 'sul';
  return {
    rotationDeg,
    distanceSectors,
    arrived: false,
    label: `${destination.placeName} · ${distanceSectors} setor(es) para ${compass}`,
  };
}
