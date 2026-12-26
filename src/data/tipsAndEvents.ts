import type { GameSettings } from '../types/game.ts';

export type NoticeKind = 'tip' | 'event';

export interface GameNoticeItem {
  id: string;
  kind: NoticeKind;
  title: string;
  message: string;
}

export interface NotificationPrefs {
  tipsAndEventsEnabled: boolean;
  showTips: boolean;
  showEvents: boolean;
}

export function resolveNotificationPrefs(
  settings?: Partial<GameSettings> | null
): NotificationPrefs {
  return {
    tipsAndEventsEnabled:
      typeof settings?.tipsAndEventsEnabled === 'boolean'
        ? settings.tipsAndEventsEnabled
        : true,
    showTips: typeof settings?.showTips === 'boolean' ? settings.showTips : true,
    showEvents: typeof settings?.showEvents === 'boolean' ? settings.showEvents : true,
  };
}

export function canShowNoticeKind(
  kind: NoticeKind,
  settings?: Partial<GameSettings> | null
): boolean {
  const prefs = resolveNotificationPrefs(settings);
  if (!prefs.tipsAndEventsEnabled) return false;
  return kind === 'tip' ? prefs.showTips : prefs.showEvents;
}

/** Intervalo mínimo entre dicas automáticas (evita poluir a tela) */
export const AUTO_TIP_INTERVAL_MS = 140_000;
/** Duração padrão de exibição de um toast discreto */
export const NOTICE_AUTO_DISMISS_MS = 8_500;

export const GAME_TIPS_CATALOG: GameNoticeItem[] = [
  {
    id: 'tip_25_maps',
    kind: 'tip',
    title: 'Exploração dos 49 Mapas (7×7)',
    message:
      'Use os portais Zaap para viajar rápido entre biomas e vasculhe os 49 setores da grade 7×7 em busca de baús e ninhos secretos.',
  },
  {
    id: 'tip_egg_aura',
    kind: 'tip',
    title: 'Aura de Ovos de Dragão',
    message:
      'Os 5 ovos escondidos não aparecem no minimapa por padrão, mas emitem brilho e partículas a menos de 25m de distância.',
  },
  {
    id: 'tip_dragon_rarity',
    kind: 'tip',
    title: 'Raridade & Rituais Dracônicos',
    message:
      'Cada dragão exige materiais específicos (escamas, núcleos, essências e relíquias) obtidos em elites, chefes, fendas, baús e no Passe.',
  },
  {
    id: 'tip_dodge_combat',
    kind: 'tip',
    title: 'Esquiva & Habilidades',
    message:
      'Reserve a Esquiva para ataques telegrafados de chefes e guarde a Suprema para limpar hordas ou quebrar escudos.',
  },
  {
    id: 'tip_tracking_scroll',
    kind: 'tip',
    title: 'Pergaminho de Rastreio',
    message:
      'Na aba Pistas dos Ovos do Santuário, você pode adquirir e usar um Pergaminho de Rastreio para indicar a direção aproximada do ninho.',
  },
  {
    id: 'tip_resources_forge',
    kind: 'tip',
    title: 'Gestão de Recursos',
    message:
      'Desmonte equipamentos duplicados de nível 1 na mochila para recuperar ouro e materiais para aprimorar seu loadout principal.',
  },
  {
    id: 'tip_incubator_speed',
    kind: 'tip',
    title: 'Acelerar Incubação',
    message:
      'Tempo para chocar por raça: Ignar 1 dia, Glacius e Sylvara 3, Noxar 7, Aetherion 14. Cuidar do ovo todo dia acelera -12h; perder um dia não pune.',
  },
];

export const GAME_EVENT_TEMPLATES: Record<string, GameNoticeItem> = {
  shadow_rift: {
    id: 'evt_shadow_rift',
    kind: 'event',
    title: 'Fenda Sombria Ativa',
    message:
      'Uma anomalia sombria foi detectada nos mapas 19–22. Purifique-a para chance de Fragmentos Abissais e pistas de Noxar.',
  },
  world_boss: {
    id: 'evt_world_boss',
    kind: 'event',
    title: 'Chefe Mundial Despertou',
    message:
      'Um guardião ancestral ronda o mundo aberto. Derrotá-lo concede equipamentos raros e materiais de ritual.',
  },
  incubation_ready: {
    id: 'evt_incubation_ready',
    kind: 'event',
    title: 'Ovo Pronto no Santuário!',
    message:
      'A incubação de um dos seus ovos foi concluída. Visite o Santuário de Dragões para despertar seu companheiro.',
  },
  season_progress: {
    id: 'evt_season_progress',
    kind: 'event',
    title: 'Passe de Temporada',
    message:
      'Há recompensas da temporada esperando no seu Passe. Resgate ouro, cristais e essências elementais.',
  },
};
