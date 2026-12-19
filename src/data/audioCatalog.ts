import type { MapId, ScreenId, WorldBiomeId } from '../types/game';

export type BgmTrackId =
  | 'title'
  | 'menu' // Alias suave compatível com chamadas legadas (remete a 'title')
  | 'character_select'
  | 'menus'
  | 'open_world'
  | 'forest'
  | 'ice'
  | 'volcano'
  | 'shadow'
  | 'cavern' // Alias compatível (remete a 'shadow')
  | 'ruins' // Alias compatível (remete a 'open_world' / místico)
  | 'combat'
  | 'boss'
  | 'boss_legendary'
  | 'boss_enraged' // Alias compatível (remete a 'boss_legendary')
  | 'dragon_sanctuary'
  | 'incubation'
  | 'dragon_evolution'
  | 'victory'
  | 'defeat';

export type CanonicalBgmId =
  | 'title'
  | 'character_select'
  | 'open_world'
  | 'forest'
  | 'ice'
  | 'volcano'
  | 'shadow'
  | 'combat'
  | 'boss'
  | 'boss_legendary'
  | 'dragon_sanctuary'
  | 'incubation'
  | 'dragon_evolution'
  | 'victory'
  | 'defeat'
  | 'menus';

export type AmbientLayerKind =
  | 'none'
  | 'forest_breeze'
  | 'ice_wind'
  | 'lava_rumble'
  | 'shadow_drone'
  | 'mystic_shimmer'
  | 'sanctuary_echo';

export type SfxCategoryId =
  | 'espadas'
  | 'machados'
  | 'impactos'
  | 'escudos'
  | 'armaduras'
  | 'passos'
  | 'corridas'
  | 'esquivas'
  | 'magias'
  | 'fogo'
  | 'gelo'
  | 'explosoes'
  | 'rugidos'
  | 'asas'
  | 'dragoes'
  | 'monstros'
  | 'chefes'
  | 'baus'
  | 'recompensas'
  | 'interface'
  | 'notificacoes';

export interface BgmCatalogEntry {
  id: CanonicalBgmId;
  title: string;
  mood: string;
  bpm: number;
  loop: boolean;
  ambient: AmbientLayerKind;
  /** Caminho opcional para faixa orquestral gravada futura (.ogg preferido no Android). */
  studioFilePath: string;
  /** Mantido false até que arquivos reais licenciados/originais sejam adicionados em public/audio/. */
  hasStudioAsset: false;
  recommendedSizeKb: string;
}

export interface SfxCatalogEntry {
  id: SfxCategoryId;
  label: string;
  maxPolyphony: number;
  minCooldownMs: number;
  pitchVariancePct: number;
  studioFilePaths: string[];
  hasStudioAsset: false;
}

export const AUDIO_PERFORMANCE_BUDGET_ANDROID = {
  preferredFormat: 'ogg_opus_or_vorbis',
  fallbackFormat: 'mp3_128kbps',
  maxSimultaneousSfxVoices: 12,
  maxBgmBuses: 2, // Crossfade Bus A / Bus B (sem sobreposição indevida)
  defaultCrossfadeSec: 0.85,
  fastCrossfadeSec: 0.45,
  bgmFadeOutOnStopSec: 0.5,
  sharedNoiseBufferSec: 1.5,
} as const;

export const BGM_CANONICAL_MAP: Record<BgmTrackId, CanonicalBgmId> = {
  title: 'title',
  menu: 'title',
  character_select: 'character_select',
  menus: 'menus',
  open_world: 'open_world',
  forest: 'forest',
  ice: 'ice',
  volcano: 'volcano',
  shadow: 'shadow',
  cavern: 'shadow',
  ruins: 'open_world',
  combat: 'combat',
  boss: 'boss',
  boss_legendary: 'boss_legendary',
  boss_enraged: 'boss_legendary',
  dragon_sanctuary: 'dragon_sanctuary',
  incubation: 'incubation',
  dragon_evolution: 'dragon_evolution',
  victory: 'victory',
  defeat: 'defeat',
};

export const AUDIO_BGM_CATALOG: BgmCatalogEntry[] = [
  {
    id: 'title',
    title: 'Tema Principal de DARKORIA',
    mood: 'Épico, sombrio e heroico (Ré dórico)',
    bpm: 74,
    loop: true,
    ambient: 'sanctuary_echo',
    studioFilePath: 'public/audio/bgm/title_main_theme.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '1200–1800 KB',
  },
  {
    id: 'character_select',
    title: 'Salão dos Heróis',
    mood: 'Medieval fantástico, nobre e contemplativo',
    bpm: 82,
    loop: true,
    ambient: 'mystic_shimmer',
    studioFilePath: 'public/audio/bgm/character_select.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '900–1400 KB',
  },
  {
    id: 'open_world',
    title: 'Horizontes das Terras Seladas',
    mood: 'Exploração ambiental ampla e esperançosa',
    bpm: 86,
    loop: true,
    ambient: 'forest_breeze',
    studioFilePath: 'public/audio/bgm/open_world_exploration.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '1100–1600 KB',
  },
  {
    id: 'forest',
    title: 'Sussurros da Floresta Antiga',
    mood: 'Natural, misteriosa e orgânica',
    bpm: 90,
    loop: true,
    ambient: 'forest_breeze',
    studioFilePath: 'public/audio/bgm/region_forest.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '900–1400 KB',
  },
  {
    id: 'ice',
    title: 'Ecos das Geleiras Eternas',
    mood: 'Atmosférica, cristalina e gélida',
    bpm: 78,
    loop: true,
    ambient: 'ice_wind',
    studioFilePath: 'public/audio/bgm/region_ice.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '900–1400 KB',
  },
  {
    id: 'volcano',
    title: 'Forja de Cinza e Magma',
    mood: 'Intensa, percussiva e ameaçadora (Frígio)',
    bpm: 112,
    loop: true,
    ambient: 'lava_rumble',
    studioFilePath: 'public/audio/bgm/region_volcano.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '1000–1500 KB',
  },
  {
    id: 'shadow',
    title: 'Brumas do Abismo',
    mood: 'Sombria, tensa e assustadora',
    bpm: 80,
    loop: true,
    ambient: 'shadow_drone',
    studioFilePath: 'public/audio/bgm/region_shadow.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '950–1400 KB',
  },
  {
    id: 'combat',
    title: 'Aço e Fúria',
    mood: 'Dinâmica, rítmica e ágil para combates comuns',
    bpm: 124,
    loop: true,
    ambient: 'none',
    studioFilePath: 'public/audio/bgm/combat_standard.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '950–1400 KB',
  },
  {
    id: 'boss',
    title: 'Sombra do Colosso',
    mood: 'Cinematográfica, grave e urgente',
    bpm: 132,
    loop: true,
    ambient: 'shadow_drone',
    studioFilePath: 'public/audio/bgm/boss_cinematic.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '1200–1800 KB',
  },
  {
    id: 'boss_legendary',
    title: 'Crepúsculo dos Imortais',
    mood: 'Épica com progressão crescente de intensidade',
    bpm: 146,
    loop: true,
    ambient: 'lava_rumble',
    studioFilePath: 'public/audio/bgm/boss_legendary.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '1400–2000 KB',
  },
  {
    id: 'dragon_sanctuary',
    title: 'Santuário dos Cinco Selos',
    mood: 'Mística, solene e ressonante',
    bpm: 68,
    loop: true,
    ambient: 'sanctuary_echo',
    studioFilePath: 'public/audio/bgm/dragon_sanctuary.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '1000–1500 KB',
  },
  {
    id: 'incubation',
    title: 'Despertar da Casca Rúnica',
    mood: 'Mágica, suave e pulsante',
    bpm: 70,
    loop: true,
    ambient: 'mystic_shimmer',
    studioFilePath: 'public/audio/bgm/dragon_incubation.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '700–1100 KB',
  },
  {
    id: 'dragon_evolution',
    title: 'Ascensão Dracônica',
    mood: 'Cerimonial, ascendente e grandiosa',
    bpm: 96,
    loop: true,
    ambient: 'mystic_shimmer',
    studioFilePath: 'public/audio/bgm/dragon_evolution.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '850–1300 KB',
  },
  {
    id: 'victory',
    title: 'Glória dos Vigias',
    mood: 'Tema triunfante em acorde maior/dórico brilhante',
    bpm: 112,
    loop: false,
    ambient: 'none',
    studioFilePath: 'public/audio/bgm/theme_victory.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '350–650 KB',
  },
  {
    id: 'defeat',
    title: 'Cinzas do Caído',
    mood: 'Dramático, melancólico e solene',
    bpm: 64,
    loop: false,
    ambient: 'shadow_drone',
    studioFilePath: 'public/audio/bgm/theme_defeat.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '350–650 KB',
  },
  {
    id: 'menus',
    title: 'Vigília Silenciosa',
    mood: 'Ambiente discreta para inventário, loja e menus',
    bpm: 66,
    loop: true,
    ambient: 'sanctuary_echo',
    studioFilePath: 'public/audio/bgm/menus_ambient.ogg',
    hasStudioAsset: false,
    recommendedSizeKb: '700–1100 KB',
  },
];

export const AUDIO_SFX_CATALOG: SfxCatalogEntry[] = [
  { id: 'espadas', label: 'Espadas e Lâminas', maxPolyphony: 3, minCooldownMs: 65, pitchVariancePct: 9, studioFilePaths: ['public/audio/sfx/sword_slash_01.ogg', 'public/audio/sfx/sword_slash_02.ogg'], hasStudioAsset: false },
  { id: 'machados', label: 'Machados e Martelos', maxPolyphony: 2, minCooldownMs: 90, pitchVariancePct: 8, studioFilePaths: ['public/audio/sfx/axe_swing_01.ogg'], hasStudioAsset: false },
  { id: 'impactos', label: 'Impactos e Críticos', maxPolyphony: 4, minCooldownMs: 48, pitchVariancePct: 10, studioFilePaths: ['public/audio/sfx/impact_light.ogg', 'public/audio/sfx/impact_crit.ogg'], hasStudioAsset: false },
  { id: 'escudos', label: 'Escudos e Bloqueio', maxPolyphony: 2, minCooldownMs: 90, pitchVariancePct: 7, studioFilePaths: ['public/audio/sfx/shield_block.ogg'], hasStudioAsset: false },
  { id: 'armaduras', label: 'Armaduras e Equipar', maxPolyphony: 2, minCooldownMs: 110, pitchVariancePct: 6, studioFilePaths: ['public/audio/sfx/armor_clink.ogg'], hasStudioAsset: false },
  { id: 'passos', label: 'Passos', maxPolyphony: 2, minCooldownMs: 260, pitchVariancePct: 12, studioFilePaths: ['public/audio/sfx/footstep_01.ogg', 'public/audio/sfx/footstep_02.ogg'], hasStudioAsset: false },
  { id: 'corridas', label: 'Corridas', maxPolyphony: 2, minCooldownMs: 180, pitchVariancePct: 12, studioFilePaths: ['public/audio/sfx/run_step_01.ogg', 'public/audio/sfx/run_step_02.ogg'], hasStudioAsset: false },
  { id: 'esquivas', label: 'Esquivas e Dash', maxPolyphony: 2, minCooldownMs: 110, pitchVariancePct: 8, studioFilePaths: ['public/audio/sfx/dodge_whoosh.ogg'], hasStudioAsset: false },
  { id: 'magias', label: 'Magias e Runas', maxPolyphony: 3, minCooldownMs: 80, pitchVariancePct: 7, studioFilePaths: ['public/audio/sfx/magic_cast.ogg'], hasStudioAsset: false },
  { id: 'fogo', label: 'Fogo e Chamas', maxPolyphony: 2, minCooldownMs: 95, pitchVariancePct: 9, studioFilePaths: ['public/audio/sfx/fire_burst.ogg'], hasStudioAsset: false },
  { id: 'gelo', label: 'Gelo e Geada', maxPolyphony: 2, minCooldownMs: 95, pitchVariancePct: 8, studioFilePaths: ['public/audio/sfx/ice_shatter.ogg'], hasStudioAsset: false },
  { id: 'explosoes', label: 'Explosões', maxPolyphony: 2, minCooldownMs: 110, pitchVariancePct: 9, studioFilePaths: ['public/audio/sfx/explosion_heavy.ogg'], hasStudioAsset: false },
  { id: 'rugidos', label: 'Rugidos Dracônicos', maxPolyphony: 2, minCooldownMs: 250, pitchVariancePct: 5, studioFilePaths: ['public/audio/sfx/roar_dragon.ogg'], hasStudioAsset: false },
  { id: 'asas', label: 'Asas e Voo', maxPolyphony: 2, minCooldownMs: 280, pitchVariancePct: 10, studioFilePaths: ['public/audio/sfx/wing_flap.ogg'], hasStudioAsset: false },
  { id: 'dragoes', label: 'Dragões e Evolução', maxPolyphony: 2, minCooldownMs: 160, pitchVariancePct: 4, studioFilePaths: ['public/audio/sfx/dragon_hatch.ogg', 'public/audio/sfx/dragon_evolve.ogg'], hasStudioAsset: false },
  { id: 'monstros', label: 'Monstros e Criaturas', maxPolyphony: 2, minCooldownMs: 180, pitchVariancePct: 12, studioFilePaths: ['public/audio/sfx/monster_growl.ogg'], hasStudioAsset: false },
  { id: 'chefes', label: 'Chefes e Mudança de Fase', maxPolyphony: 2, minCooldownMs: 300, pitchVariancePct: 4, studioFilePaths: ['public/audio/sfx/boss_warning.ogg', 'public/audio/sfx/boss_phase.ogg'], hasStudioAsset: false },
  { id: 'baus', label: 'Baús e Descobertas', maxPolyphony: 2, minCooldownMs: 160, pitchVariancePct: 5, studioFilePaths: ['public/audio/sfx/chest_open.ogg'], hasStudioAsset: false },
  { id: 'recompensas', label: 'Recompensas, Ouro e XP', maxPolyphony: 3, minCooldownMs: 55, pitchVariancePct: 8, studioFilePaths: ['public/audio/sfx/coin_pickup.ogg', 'public/audio/sfx/xp_orb.ogg'], hasStudioAsset: false },
  { id: 'interface', label: 'Interface e Menus', maxPolyphony: 2, minCooldownMs: 45, pitchVariancePct: 4, studioFilePaths: ['public/audio/sfx/ui_click.ogg'], hasStudioAsset: false },
  { id: 'notificacoes', label: 'Notificações e Missões', maxPolyphony: 2, minCooldownMs: 180, pitchVariancePct: 3, studioFilePaths: ['public/audio/sfx/notification_chime.ogg'], hasStudioAsset: false },
];

export function resolveCanonicalBgmId(track: BgmTrackId): CanonicalBgmId {
  return BGM_CANONICAL_MAP[track] ?? 'title';
}

export function getBgmTrackForScreen(screen: ScreenId, lastVictory?: boolean): BgmTrackId {
  switch (screen) {
    case 'splash':
    case 'menu':
      return 'title';
    case 'characters':
      return 'character_select';
    case 'dragons':
      return 'dragon_sanctuary';
    case 'treasures':
      return 'incubation';
    case 'result':
      return lastVictory === false ? 'defeat' : 'victory';
    case 'inventory':
    case 'shop':
    case 'battle_pass':
    case 'missions':
    case 'profile':
    case 'journal':
    case 'maps':
    case 'world_map':
    case 'campaign':
    case 'multiplayer':
    default:
      return 'menus';
  }
}

export function getBgmTrackForBiome(biome: WorldBiomeId | undefined | null): BgmTrackId {
  switch (biome) {
    case 'ignar_volcanic':
      return 'volcano';
    case 'glacius_peaks':
      return 'ice';
    case 'noxar_swamp':
      return 'shadow';
    case 'cursed_forest':
      return 'forest';
    case 'aetherion_sanctuary':
      return 'dragon_sanctuary';
    case 'bastilha_hub':
    case 'ancient_ruins':
    default:
      return 'open_world';
  }
}

export function getBgmTrackForMap(mapId: MapId): BgmTrackId {
  switch (mapId) {
    case 'lost_volcano':
      return 'volcano';
    case 'frozen_valley':
      return 'ice';
    case 'abyssal_cavern':
    case 'deep_dungeon':
    case 'shadow_forest':
      return 'shadow';
    case 'celestial_temple':
      return 'dragon_sanctuary';
    case 'eldoria_ruins':
      return 'open_world';
    case 'cursed_forest':
    case 'ancestral_forest':
    default:
      return 'forest';
  }
}
