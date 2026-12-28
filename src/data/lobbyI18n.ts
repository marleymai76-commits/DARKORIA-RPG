export interface LobbyControlI18nEntry {
  key: string;
  label: string;
  shortLabel?: string;
  kicker?: string;
  ariaLabel: string;
  tooltip: string;
}

/**
 * Central PT-PT UI dictionary for the DARKORIA Main Lobby & World Event HUD.
 * Every interactive button/icon holds a unique i18n key and deterministic role.
 */
export const LOBBY_I18N_PT_PT = {
  // Top bar
  'lobby.top.profile': {
    key: 'lobby.top.profile',
    label: 'Perfil',
    ariaLabel: 'Abrir Perfil, Títulos e Conquistas',
    tooltip: 'Perfil do Jogador, Títulos e Conquistas',
  },
  'lobby.top.coins': {
    key: 'lobby.top.coins',
    label: 'Ouro',
    ariaLabel: 'Ouro — Abrir Loja',
    tooltip: 'Ouro · Abrir Loja e Forja',
  },
  'lobby.top.crystals': {
    key: 'lobby.top.crystals',
    label: 'Cristais',
    ariaLabel: 'Cristais — Abrir Loja, aba Cristais',
    tooltip: 'Cristais · Loja, aba Cristais',
  },
  'lobby.top.quality': {
    key: 'lobby.top.quality',
    label: 'Gráficos',
    ariaLabel: 'Alternar qualidade gráfica Android',
    tooltip: 'Alternar qualidade gráfica Android (Baixa / Média / Alta)',
  },
  'lobby.top.accountLink': {
    key: 'lobby.top.accountLink',
    label: 'Conta',
    ariaLabel: 'Associar conta Google ou e-mail',
    tooltip: 'Associar conta Google ou E-mail',
  },
  'lobby.top.accountCloud': {
    key: 'lobby.top.accountCloud',
    label: 'Nuvem',
    shortLabel: 'Local',
    ariaLabel: 'Estado da sincronização na nuvem',
    tooltip: 'Ver estado da conta na nuvem no Perfil',
  },
  'lobby.top.admin': {
    key: 'lobby.top.admin',
    label: 'Admin',
    ariaLabel: 'Abrir Painel de Administração',
    tooltip: 'Painel de Administração',
  },
  'lobby.top.vipPass': {
    key: 'lobby.top.vipPass',
    label: 'Passe de Batalha',
    ariaLabel: 'Abrir Passe de Batalha (DARK)',
    tooltip: 'Passe de Batalha · Recompensas Sazonais',
  },
  'lobby.top.notifications': {
    key: 'lobby.top.notifications',
    label: 'Notificações',
    ariaLabel: 'Abrir painel de Notificações',
    tooltip: 'Notificações e recompensas pendentes',
  },
  'lobby.top.audio': {
    key: 'lobby.top.audio',
    label: 'Áudio',
    ariaLabel: 'Controlar volume de música e efeitos',
    tooltip: 'Áudio rápido (Música e Efeitos)',
  },
  'lobby.top.settings': {
    key: 'lobby.top.settings',
    label: 'Configurações',
    ariaLabel: 'Abrir Configurações do jogo',
    tooltip: 'Configurações, controles e qualidade gráfica',
  },

  // Left vertical rail
  'lobby.left.shop': {
    key: 'lobby.left.shop',
    label: 'Loja',
    ariaLabel: 'Abrir Loja (ouro, forja, baús, heróis e cristais)',
    tooltip: 'Loja do jogo: equipamentos, forja, baús e cristais em abas (preço fixo)',
  },
  'lobby.left.premium': {
    key: 'lobby.left.premium',
    label: 'VIP',
    ariaLabel: 'Abrir Loja de Cristais (VIP)',
    tooltip: 'Loja de Cristais e Pacotes VIP',
  },
  'lobby.left.battlePass': {
    key: 'lobby.left.battlePass',
    label: 'Passe',
    ariaLabel: 'Abrir Passe de Batalha Sazonal',
    tooltip: 'Passe de Batalha Sazonal',
  },
  'lobby.left.skins': {
    key: 'lobby.left.skins',
    label: 'Skins',
    ariaLabel: 'Abrir coleção de Skins dos heróis e dragões',
    tooltip: 'Skins: ver, equipar e como ganhar jogando (só visual)',
  },
  'lobby.left.professions': {
    key: 'lobby.left.professions',
    label: 'Profissões',
    ariaLabel: 'Abrir Profissões e Mercado entre jogadores',
    tooltip: 'Profissões e Mercado entre jogadores: coletar, fabricar e anunciar',
  },
  'lobby.left.missions': {
    key: 'lobby.left.missions',
    label: 'Missões',
    ariaLabel: 'Abrir Missões Diárias e Semanais',
    tooltip: 'Missões Diárias e Semanais',
  },
  'lobby.left.events': {
    key: 'lobby.left.events',
    label: 'Eventos',
    ariaLabel: 'Abrir Eventos e Crônicas das Ameaças',
    tooltip: 'Eventos Mundiais e Crônicas das Ameaças',
  },

  // Right vertical rail
  'lobby.right.heroSummary': {
    key: 'lobby.right.heroSummary',
    label: 'Herói',
    ariaLabel: 'Abrir resumo do Herói e Campanha',
    tooltip: 'Resumo do Herói, Dragão e Campanha',
  },
  'lobby.right.multiplayer': {
    key: 'lobby.right.multiplayer',
    label: 'Online',
    ariaLabel: 'Abrir Online: Salas, Chefe Mundial, Guildas, Ranking e Chat',
    tooltip: 'Online · Salas, Guildas, Ranking e Chat',
  },
  'lobby.right.season2': {
    key: 'lobby.right.season2',
    label: 'Temp. 2',
    ariaLabel: 'Entrar na Temporada 2: O Despertar dos Céus',
    tooltip: 'Temporada 2: O Despertar dos Céus',
  },
  'lobby.right.ranking': {
    key: 'lobby.right.ranking',
    label: 'Ranking',
    ariaLabel: 'Abrir Ranking Global de Caçadores',
    tooltip: 'Ranking Global de Caçadores',
  },
  'lobby.left.campaign': {
    key: 'lobby.left.campaign',
    label: 'Campanha',
    ariaLabel: 'Abrir Campanha e suas fases',
    tooltip: 'Campanha · Fases e capítulos da história',
  },
  'lobby.right.dragons': {
    key: 'lobby.right.dragons',
    label: 'Dragões',
    ariaLabel: 'Abrir Santuário dos Dragões',
    tooltip: 'Santuário e Evolução dos Dragões',
  },

  // Modes & World Event bar
  'lobby.modes.openWorld': {
    key: 'lobby.modes.openWorld',
    label: 'MUNDO ABERTO',
    kicker: 'EXPLORAÇÃO 3D',
    ariaLabel: 'Entrar diretamente no Mundo Aberto 3D',
    tooltip: 'Entrar agora no Mundo Aberto 3D',
  },
  'lobby.modes.mapSelector': {
    key: 'lobby.modes.mapSelector',
    label: 'MAPA',
    kicker: 'MODO · MAPA',
    ariaLabel: 'Alterar modo de arena e mapa da caçada',
    tooltip: 'Escolher mapa e modo de arena antes de jogar',
  },
  'lobby.event.banner': {
    key: 'lobby.event.banner',
    label: 'EVENTO MUNDIAL',
    shortLabel: 'Ver',
    ariaLabel: 'Ver detalhes do Evento Mundial ativo',
    tooltip: 'Abrir detalhes, região e recompensas do Evento Mundial',
  },
  'lobby.event.chronicles': {
    key: 'lobby.event.chronicles',
    label: 'Crônicas',
    ariaLabel: 'Abrir Crônicas das Ameaças no Diário',
    tooltip: 'Abrir Crônicas das Ameaças (Diário de Eventos)',
  },

  // Bottom dock & CTA
  'lobby.dock.inventory': {
    key: 'lobby.dock.inventory',
    label: 'INVENTÁRIO',
    ariaLabel: 'Abrir Inventário e Mochila',
    tooltip: 'Mochila, materiais e todos os itens',
  },
  'lobby.dock.equipment': {
    key: 'lobby.dock.equipment',
    label: 'EQUIP.',
    ariaLabel: 'Abrir Equipamento e Armas',
    tooltip: 'Equipar e melhorar armas e equipamentos',
  },
  'lobby.dock.builds': {
    key: 'lobby.dock.builds',
    label: 'HERÓIS',
    ariaLabel: 'Abrir Heróis, Talentos e Builds',
    tooltip: 'Escolher herói, talentos e builds',
  },
  'lobby.dock.treasures': {
    key: 'lobby.dock.treasures',
    label: 'TESOUROS',
    ariaLabel: 'Abrir Tesouros Ancestrais e Incubação',
    tooltip: 'Incubação de Ovos e Tesouros Ancestrais',
  },
  'lobby.dock.journal': {
    key: 'lobby.dock.journal',
    label: 'DIÁRIO',
    ariaLabel: 'Abrir Diário, Bestiário e Crônicas',
    tooltip: 'Diário de aventuras, bestiário e crônicas',
  },
  'lobby.dock.worldMap': {
    key: 'lobby.dock.worldMap',
    label: 'MAPA',
    ariaLabel: 'Abrir Mapa Mundial Interativo',
    tooltip: 'Mapa Mundial e Regiões',
  },
  'lobby.cta.play': {
    key: 'lobby.cta.play',
    label: 'JOGAR',
    ariaLabel: 'Iniciar partida no mapa selecionado',
    tooltip: 'Iniciar partida agora no mapa selecionado',
  },
} as const satisfies Record<string, LobbyControlI18nEntry>;

export type LobbyI18nKey = keyof typeof LOBBY_I18N_PT_PT;
