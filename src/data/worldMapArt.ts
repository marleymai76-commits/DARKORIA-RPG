export type MapRegionArtId = 'hub' | 'ignar' | 'glacius' | 'sylvara' | 'noxar' | 'aetherion';

export type MonumentKind =
  | 'bastion_citadel_crest'
  | 'volcanic_arch'
  | 'magma_caldera'
  | 'basalt_spire'
  | 'ember_fortress_gate'
  | 'frost_fire_monolith'
  | 'glacial_citadel_gate'
  | 'frozen_obelisk'
  | 'mirror_altar'
  | 'boreal_arch'
  | 'ancient_world_tree'
  | 'emerald_root_arch'
  | 'moss_sanctuary_bell'
  | 'swamp_totem_ring'
  | 'ruined_crypt_gate'
  | 'broken_east_bridge'
  | 'bone_cathedral'
  | 'shadow_rift_monolith'
  | 'reed_lantern_shrine'
  | 'celestial_armillary'
  | 'eternity_colonnade'
  | 'golden_throne_dais'
  | 'floating_spire_cluster'
  | 'amber_stair_arch'
  | 'spectral_crossroad_cairn';

export type EnvPropKind =
  | 'magma_vent'
  | 'ember_brazier'
  | 'charred_trunk'
  | 'obsidian_shard'
  | 'ash_mound'
  | 'ice_crystal'
  | 'frost_pine'
  | 'snow_drift'
  | 'frozen_ruin_pillar'
  | 'ancient_oak'
  | 'giant_mushroom'
  | 'moss_monolith'
  | 'emerald_ferns'
  | 'willow_root'
  | 'swamp_lantern'
  | 'dead_tree'
  | 'tombstone'
  | 'shadow_pillar'
  | 'reed_cluster'
  | 'bone_cairn'
  | 'marble_column'
  | 'floating_crystal'
  | 'sun_brazier'
  | 'star_obelisk'
  | 'ruined_arch_stone'
  | 'war_banner'
  | 'golden_urn';

export type MapWeatherKind =
  | 'embers'
  | 'snow'
  | 'spores'
  | 'ash'
  | 'mist'
  | 'starlight'
  | 'void_motes';

export interface WorldMapArtSpec {
  tileId: string;
  region: MapRegionArtId;
  artTitle: string;
  monument: MonumentKind;
  envProps: [EnvPropKind, EnvPropKind, EnvPropKind];
  weather: MapWeatherKind;
  weatherIntensity: number; // 0.3 .. 1.0
  accentHex: number;
  secondaryHex: number;
  cliffHex: number;
  fogTintHex: number;
  fogBlend: number; // subtle blend factor (0.12 .. 0.32) so readability stays crisp
  elevationScale: number; // 0.6 .. 1.8 vertical cliff/rim scale
  soundscapeHint: string;
  poiLabel: string;
}

export const WORLD_MAP_ART_BY_ID: Record<string, WorldMapArtSpec> = {
  // HUB CENTRAL [0,0]
  world_0_0: {
    tileId: 'world_0_0',
    region: 'hub',
    artTitle: 'Cidadela da Bastilha',
    monument: 'bastion_citadel_crest',
    envProps: ['war_banner', 'sun_brazier', 'marble_column'],
    weather: 'embers',
    weatherIntensity: 0.35,
    accentHex: 0xf59e0b,
    secondaryHex: 0x94a3b8,
    cliffHex: 0x2c2838,
    fogTintHex: 0x1a1626,
    fogBlend: 0.14,
    elevationScale: 1.0,
    soundscapeHint: 'hub_forja_e_sinos',
    poiLabel: 'Selo Real da Bastilha',
  },

  // --- REGIÃO SYLVARA / FLORESTAS & RUÍNAS ---
  world_0_1: {
    tileId: 'world_0_1',
    region: 'sylvara',
    artTitle: 'Bosque das Raízes Sussurrantes',
    monument: 'emerald_root_arch',
    envProps: ['ancient_oak', 'emerald_ferns', 'moss_monolith'],
    weather: 'spores',
    weatherIntensity: 0.55,
    accentHex: 0x34d399,
    secondaryHex: 0x7c3aed,
    cliffHex: 0x1d2b24,
    fogTintHex: 0x12221c,
    fogBlend: 0.18,
    elevationScale: 0.9,
    soundscapeHint: 'floresta_vento_folhas',
    poiLabel: 'Arco das Raízes Antigas',
  },
  world_0_2: {
    tileId: 'world_0_2',
    region: 'sylvara',
    artTitle: 'Coração da Árvore Ancestral',
    monument: 'ancient_world_tree',
    envProps: ['willow_root', 'giant_mushroom', 'moss_monolith'],
    weather: 'spores',
    weatherIntensity: 0.85,
    accentHex: 0x10b981,
    secondaryHex: 0xa7f3d0,
    cliffHex: 0x192821,
    fogTintHex: 0x0f241d,
    fogBlend: 0.22,
    elevationScale: 1.25,
    soundscapeHint: 'floresta_sagrada_ecos',
    poiLabel: 'Grande Árvore Ancestral',
  },
  world_1_1: {
    tileId: 'world_1_1',
    region: 'sylvara',
    artTitle: 'Orla Esmeralda Úmida',
    monument: 'moss_sanctuary_bell',
    envProps: ['willow_root', 'emerald_ferns', 'swamp_lantern'],
    weather: 'mist',
    weatherIntensity: 0.6,
    accentHex: 0x2dd4bf,
    secondaryHex: 0x34d399,
    cliffHex: 0x1b2926,
    fogTintHex: 0x102424,
    fogBlend: 0.22,
    elevationScale: 0.78,
    soundscapeHint: 'cachoeira_e_umidade',
    poiLabel: 'Sino Musgoso da Orla',
  },
  world_1_2: {
    tileId: 'world_1_2',
    region: 'sylvara',
    artTitle: 'Encruzilhada dos Espectros',
    monument: 'spectral_crossroad_cairn',
    envProps: ['dead_tree', 'moss_monolith', 'tombstone'],
    weather: 'mist',
    weatherIntensity: 0.7,
    accentHex: 0xa855f7,
    secondaryHex: 0x38bdf8,
    cliffHex: 0x232030,
    fogTintHex: 0x1a1529,
    fogBlend: 0.24,
    elevationScale: 0.95,
    soundscapeHint: 'vento_espectral_galhos',
    poiLabel: 'Monólito da Encruzilhada',
  },
  world_m1_1: {
    tileId: 'world_m1_1',
    region: 'ignar',
    artTitle: 'Bosque Rubro da Fronteira',
    monument: 'volcanic_arch',
    envProps: ['charred_trunk', 'ash_mound', 'ember_brazier'],
    weather: 'ash',
    weatherIntensity: 0.72,
    accentHex: 0xf97316,
    secondaryHex: 0xdc2626,
    cliffHex: 0x291a16,
    fogTintHex: 0x261410,
    fogBlend: 0.22,
    elevationScale: 1.05,
    soundscapeHint: 'floresta_em_brasas',
    poiLabel: 'Portal Carbonizado da Fronteira',
  },

  // --- REGIÃO NOXAR / PÂNTANOS, CRIPTAS & SOMBRAS ---
  world_1_0: {
    tileId: 'world_1_0',
    region: 'noxar',
    artTitle: 'Pântano dos Sussurros',
    monument: 'swamp_totem_ring',
    envProps: ['reed_cluster', 'swamp_lantern', 'willow_root'],
    weather: 'mist',
    weatherIntensity: 0.78,
    accentHex: 0x10b981,
    secondaryHex: 0x6ee7b7,
    cliffHex: 0x172421,
    fogTintHex: 0x0e1d1a,
    fogBlend: 0.25,
    elevationScale: 0.72,
    soundscapeHint: 'pantano_bolhas_e_insetos',
    poiLabel: 'Círculo de Totens do Brejo',
  },
  world_2_0: {
    tileId: 'world_2_0',
    region: 'noxar',
    artTitle: 'Fenda do Eclipse Profundo',
    monument: 'shadow_rift_monolith',
    envProps: ['shadow_pillar', 'dead_tree', 'swamp_lantern'],
    weather: 'void_motes',
    weatherIntensity: 0.9,
    accentHex: 0x9333ea,
    secondaryHex: 0x10b981,
    cliffHex: 0x181326,
    fogTintHex: 0x140d24,
    fogBlend: 0.26,
    elevationScale: 1.35,
    soundscapeHint: 'abismo_sombrio_pulsante',
    poiLabel: 'Monólito da Fenda Sombria',
  },
  world_2_1: {
    tileId: 'world_2_1',
    region: 'noxar',
    artTitle: 'Bosque de Juncos Fátuos',
    monument: 'reed_lantern_shrine',
    envProps: ['reed_cluster', 'swamp_lantern', 'giant_mushroom'],
    weather: 'mist',
    weatherIntensity: 0.75,
    accentHex: 0x34d399,
    secondaryHex: 0x818cf8,
    cliffHex: 0x162226,
    fogTintHex: 0x0f1e22,
    fogBlend: 0.22,
    elevationScale: 0.8,
    soundscapeHint: 'juncos_vento_noturno',
    poiLabel: 'Santuário das Luzes Fátuas',
  },
  world_2_2: {
    tileId: 'world_2_2',
    region: 'noxar',
    artTitle: 'Cripta da Neblina Verde',
    monument: 'ruined_crypt_gate',
    envProps: ['tombstone', 'shadow_pillar', 'bone_cairn'],
    weather: 'void_motes',
    weatherIntensity: 0.8,
    accentHex: 0x22c55e,
    secondaryHex: 0x7e22ce,
    cliffHex: 0x1a1e24,
    fogTintHex: 0x0e1c17,
    fogBlend: 0.28,
    elevationScale: 1.2,
    soundscapeHint: 'cripta_goteiras_ecos',
    poiLabel: 'Portão da Cripta Verde',
  },
  world_2_m1: {
    tileId: 'world_2_m1',
    region: 'noxar',
    artTitle: 'Catacumbas dos Ossos',
    monument: 'bone_cathedral',
    envProps: ['bone_cairn', 'tombstone', 'shadow_pillar'],
    weather: 'void_motes',
    weatherIntensity: 0.88,
    accentHex: 0xa855f7,
    secondaryHex: 0xc084fc,
    cliffHex: 0x1c1724,
    fogTintHex: 0x160f21,
    fogBlend: 0.27,
    elevationScale: 1.3,
    soundscapeHint: 'catacumba_coro_distante',
    poiLabel: 'Catedral das Catacumbas',
  },

  // --- REGIÃO RUÍNAS ANTIGAS & AETHERION ---
  world_0_m1: {
    tileId: 'world_0_m1',
    region: 'aetherion',
    artTitle: 'Pátio das Ruínas Imperiais',
    monument: 'eternity_colonnade',
    envProps: ['ruined_arch_stone', 'marble_column', 'golden_urn'],
    weather: 'ash',
    weatherIntensity: 0.45,
    accentHex: 0xd97706,
    secondaryHex: 0xfde68a,
    cliffHex: 0x2e2a2c,
    fogTintHex: 0x1e1a21,
    fogBlend: 0.16,
    elevationScale: 1.05,
    soundscapeHint: 'ruinas_vento_pedra',
    poiLabel: 'Colunata Imperial Quebrada',
  },
  world_1_m1: {
    tileId: 'world_1_m1',
    region: 'noxar',
    artTitle: 'Ponte Quebrada do Leste',
    monument: 'broken_east_bridge',
    envProps: ['ruined_arch_stone', 'reed_cluster', 'swamp_lantern'],
    weather: 'mist',
    weatherIntensity: 0.65,
    accentHex: 0xf59e0b,
    secondaryHex: 0x38bdf8,
    cliffHex: 0x25262e,
    fogTintHex: 0x161b24,
    fogBlend: 0.2,
    elevationScale: 0.95,
    soundscapeHint: 'rio_pedras_e_vento',
    poiLabel: 'Arco da Ponte Quebrada',
  },
  world_0_m2: {
    tileId: 'world_0_m2',
    region: 'aetherion',
    artTitle: 'Trono Celestial de Aetherion',
    monument: 'golden_throne_dais',
    envProps: ['marble_column', 'sun_brazier', 'star_obelisk'],
    weather: 'starlight',
    weatherIntensity: 0.92,
    accentHex: 0xfbbf24,
    secondaryHex: 0xfef08a,
    cliffHex: 0x363026,
    fogTintHex: 0x211b14,
    fogBlend: 0.18,
    elevationScale: 1.45,
    soundscapeHint: 'templo_celestial_harpa',
    poiLabel: 'Dais do Trono Celestial',
  },
  world_1_m2: {
    tileId: 'world_1_m2',
    region: 'aetherion',
    artTitle: 'Alameda dos Pilares Dourados',
    monument: 'eternity_colonnade',
    envProps: ['marble_column', 'golden_urn', 'floating_crystal'],
    weather: 'starlight',
    weatherIntensity: 0.72,
    accentHex: 0xf59e0b,
    secondaryHex: 0xfde047,
    cliffHex: 0x332d25,
    fogTintHex: 0x1f1b16,
    fogBlend: 0.15,
    elevationScale: 1.15,
    soundscapeHint: 'alameda_ecos_dourados',
    poiLabel: 'Pórtico dos Pilares Eternos',
  },
  world_2_m2: {
    tileId: 'world_2_m2',
    region: 'aetherion',
    artTitle: 'Observatório Astral Caído',
    monument: 'celestial_armillary',
    envProps: ['star_obelisk', 'floating_crystal', 'marble_column'],
    weather: 'starlight',
    weatherIntensity: 0.95,
    accentHex: 0x60a5fa,
    secondaryHex: 0xfbbf24,
    cliffHex: 0x242636,
    fogTintHex: 0x14182b,
    fogBlend: 0.22,
    elevationScale: 1.5,
    soundscapeHint: 'observatorio_estelar_sino',
    poiLabel: 'Esfera Armilar Celestial',
  },
  world_m1_m2: {
    tileId: 'world_m1_m2',
    region: 'aetherion',
    artTitle: 'Escadaria das Ilhas de Âmbar',
    monument: 'floating_spire_cluster',
    envProps: ['floating_crystal', 'golden_urn', 'sun_brazier'],
    weather: 'starlight',
    weatherIntensity: 0.8,
    accentHex: 0xf59e0b,
    secondaryHex: 0xfb923c,
    cliffHex: 0x342820,
    fogTintHex: 0x241914,
    fogBlend: 0.2,
    elevationScale: 1.38,
    soundscapeHint: 'altitudes_vento_cristal',
    poiLabel: 'Espiral Flutuante de Âmbar',
  },

  // --- REGIÃO IGNAR / VULCÕES & CINZAS ---
  world_m1_0: {
    tileId: 'world_m1_0',
    region: 'ignar',
    artTitle: 'Desfiladeiro Flamejante',
    monument: 'magma_caldera',
    envProps: ['magma_vent', 'ember_brazier', 'obsidian_shard'],
    weather: 'embers',
    weatherIntensity: 0.9,
    accentHex: 0xf97316,
    secondaryHex: 0xef4444,
    cliffHex: 0x261513,
    fogTintHex: 0x26110e,
    fogBlend: 0.24,
    elevationScale: 1.45,
    soundscapeHint: 'vulcao_lava_borbulhante',
    poiLabel: 'Caldeira de Magma Vivo',
  },
  world_m1_m1: {
    tileId: 'world_m1_m1',
    region: 'ignar',
    artTitle: 'Vale das Cinzas Antigas',
    monument: 'basalt_spire',
    envProps: ['ash_mound', 'charred_trunk', 'ruined_arch_stone'],
    weather: 'ash',
    weatherIntensity: 0.85,
    accentHex: 0xf97316,
    secondaryHex: 0x9ca3af,
    cliffHex: 0x2b2422,
    fogTintHex: 0x231d1c,
    fogBlend: 0.25,
    elevationScale: 1.25,
    soundscapeHint: 'cinzas_vento_seco',
    poiLabel: 'Agulha de Basalto Negro',
  },
  world_m2_m1: {
    tileId: 'world_m2_m1',
    region: 'ignar',
    artTitle: 'Fortaleza da Forja Vulcânica',
    monument: 'ember_fortress_gate',
    envProps: ['ember_brazier', 'obsidian_shard', 'war_banner'],
    weather: 'embers',
    weatherIntensity: 0.88,
    accentHex: 0xef4444,
    secondaryHex: 0xfbbf24,
    cliffHex: 0x211414,
    fogTintHex: 0x211110,
    fogBlend: 0.23,
    elevationScale: 1.55,
    soundscapeHint: 'forja_metal_e_fogo',
    poiLabel: 'Portão da Forja de Obsidiana',
  },
  world_m2_m2: {
    tileId: 'world_m2_m2',
    region: 'ignar',
    artTitle: 'Cratera do Gelo Ardente',
    monument: 'frost_fire_monolith',
    envProps: ['magma_vent', 'ice_crystal', 'obsidian_shard'],
    weather: 'embers',
    weatherIntensity: 0.95,
    accentHex: 0xf97316,
    secondaryHex: 0x38bdf8,
    cliffHex: 0x241d26,
    fogTintHex: 0x1b1724,
    fogBlend: 0.24,
    elevationScale: 1.7,
    soundscapeHint: 'vapor_gelo_e_lava',
    poiLabel: 'Monólito da Dualidade Elemental',
  },

  // --- REGIÃO GLACIUS / GELO & NEVE ---
  world_m2_0: {
    tileId: 'world_m2_0',
    region: 'glacius',
    artTitle: 'Lago dos Espelhos Glaciais',
    monument: 'mirror_altar',
    envProps: ['ice_crystal', 'snow_drift', 'frozen_ruin_pillar'],
    weather: 'snow',
    weatherIntensity: 0.82,
    accentHex: 0x38bdf8,
    secondaryHex: 0xe0f2fe,
    cliffHex: 0x1e3547,
    fogTintHex: 0x132636,
    fogBlend: 0.24,
    elevationScale: 1.5,
    soundscapeHint: 'gelo_trincando_vento',
    poiLabel: 'Altar do Lago Espelhado',
  },
  world_m2_1: {
    tileId: 'world_m2_1',
    region: 'glacius',
    artTitle: 'Desfiladeiro do Vento Branco',
    monument: 'boreal_arch',
    envProps: ['frost_pine', 'snow_drift', 'ice_crystal'],
    weather: 'snow',
    weatherIntensity: 0.92,
    accentHex: 0x7dd3fc,
    secondaryHex: 0xbae6fd,
    cliffHex: 0x243b4e,
    fogTintHex: 0x182b3b,
    fogBlend: 0.28,
    elevationScale: 1.65,
    soundscapeHint: 'nevasca_desfiladeiro',
    poiLabel: 'Arco Boreal do Vento',
  },
  world_m1_2: {
    tileId: 'world_m1_2',
    region: 'glacius',
    artTitle: 'Floresta dos Pinheiros de Geada',
    monument: 'frozen_obelisk',
    envProps: ['frost_pine', 'snow_drift', 'moss_monolith'],
    weather: 'snow',
    weatherIntensity: 0.68,
    accentHex: 0x67e8f9,
    secondaryHex: 0xa5f3fc,
    cliffHex: 0x1c3140,
    fogTintHex: 0x142530,
    fogBlend: 0.22,
    elevationScale: 1.15,
    soundscapeHint: 'pinheiros_neve_silencio',
    poiLabel: 'Obelisco da Geada Boreal',
  },
  world_m2_2: {
    tileId: 'world_m2_2',
    region: 'glacius',
    artTitle: 'Cidadela do Abismo do Inverno',
    monument: 'glacial_citadel_gate',
    envProps: ['frozen_ruin_pillar', 'ice_crystal', 'war_banner'],
    weather: 'snow',
    weatherIntensity: 0.98,
    accentHex: 0x38bdf8,
    secondaryHex: 0x818cf8,
    cliffHex: 0x192a3d,
    fogTintHex: 0x101e30,
    fogBlend: 0.28,
    elevationScale: 1.8,
    soundscapeHint: 'cidadela_vento_polar',
    poiLabel: 'Portão do Zero Absoluto',
  },
};

export function getWorldMapArtSpec(tileId: string | null | undefined): WorldMapArtSpec | null {
  if (!tileId) return null;
  return WORLD_MAP_ART_BY_ID[tileId] ?? null;
}
