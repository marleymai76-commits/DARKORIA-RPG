import type { DragonId, PlayerProfile } from '../types/game.ts';
import { WORLD_MAP_BY_ID } from './worldMap.ts';

export const TRACKING_SCROLL_ITEM_ID = 'drg_tracking_scroll';
export const TRACKING_SCROLL_GOLD_PRICE = 500;
export const TRACKING_SCROLL_DURATION_SEC = 90;
export const HIDDEN_EGG_PROXIMITY_METERS = 25;

export type HiddenEggMechanic =
  | 'guardian'
  | 'ice_seal'
  | 'totems'
  | 'shadow_rift'
  | 'celestial_altar';

export interface HiddenEggWorldDef {
  dragonId: DragonId;
  name: string;
  rarityLabel: string;
  rarityColor: string;
  mapRangeLabel: string;
  candidateTileIds: string[];
  dynamicTileRotation?: boolean;
  mechanic: HiddenEggMechanic;
  mechanicLabel: string;
  guardianName: string;
  narrativeClue: string;
  primaryColor: string;
  glowColor: string;
  requiredAwakenedOthers: number;
  requiredTotems: number;
  /** Posição secreta fora da trilha principal (0..1 relativa à arena) */
  nestPct: { x: number; y: number };
}

/**
 * Distribuição escondida dos 5 Ovos de Dragão pelos 49 mapas (grade 7×7) do mundo aberto.
 * Mantém compatibilidade total com saves existentes: ovos já encontrados/chocados
 * nunca voltam a ser ocultados.
 */
export const HIDDEN_WORLD_EGGS: Record<DragonId, HiddenEggWorldDef> = {
  ignar: {
    dragonId: 'ignar',
    name: 'Ovo de Ignar',
    rarityLabel: 'Raro',
    rarityColor: '#60A5FA',
    mapRangeLabel: 'Mapas 4–7 (Vulcânicos / Áridos)',
    candidateTileIds: ['world_m1_0', 'world_m2_m1', 'world_m2_m2', 'world_m1_m1'],
    mechanic: 'guardian',
    mechanicLabel: 'Protegido por Guardião de Elite',
    guardianName: 'Guardião Magmático do Ninho',
    narrativeClue:
      'Longe da estrada principal, entre encostas de basalto e fendas ardentes nos mapas vulcânicos, brasas que não se apagam revelam um ninho oculto guardado por um sentinela de elite.',
    primaryColor: '#EF4444',
    glowColor: '#FB923C',
    requiredAwakenedOthers: 0,
    requiredTotems: 0,
    nestPct: { x: 0.84, y: 0.19 },
  },
  glacius: {
    dragonId: 'glacius',
    name: 'Ovo de Glacius',
    rarityLabel: 'Épico',
    rarityColor: '#C084FC',
    mapRangeLabel: 'Mapas 9–13 (Regiões Glaciais)',
    candidateTileIds: ['world_m2_0', 'world_m2_1', 'world_m1_2', 'world_m2_2'],
    mechanic: 'ice_seal',
    mechanicLabel: 'Selado em Gelo Ancestral',
    guardianName: 'Guardião da Geada do Ninho',
    narrativeClue:
      'Nos picos varridos por tempestades de neve e desfiladeiros boreais, o frio intenso cristaliza um ovo selado sob o gelo ancestral. Quebre o selo vencendo o guardião local.',
    primaryColor: '#38BDF8',
    glowColor: '#7DD3FC',
    requiredAwakenedOthers: 0,
    requiredTotems: 0,
    nestPct: { x: 0.16, y: 0.21 },
  },
  sylvara: {
    dragonId: 'sylvara',
    name: 'Ovo de Sylvara',
    rarityLabel: 'Épico',
    rarityColor: '#C084FC',
    mapRangeLabel: 'Mapas 14–18 (Florestas / Ruínas)',
    candidateTileIds: ['world_0_1', 'world_0_2', 'world_1_1', 'world_1_2', 'world_m1_1'],
    mechanic: 'totems',
    mechanicLabel: 'Ativar 3 Totens Ocultos',
    guardianName: 'Guardião Espinheiro do Ninho',
    narrativeClue:
      'Entre troncos retorcidos e ruínas tomadas por musgo nas florestas antigas, três totens adormecidos guardam o segredo. Desperte-os para revelar o ninho esmeralda.',
    primaryColor: '#10B981',
    glowColor: '#4ADE80',
    requiredAwakenedOthers: 0,
    requiredTotems: 3,
    nestPct: { x: 0.83, y: 0.81 },
  },
  noxar: {
    dragonId: 'noxar',
    name: 'Ovo de Noxar',
    rarityLabel: 'Lendário',
    rarityColor: '#FBBF24',
    mapRangeLabel: 'Mapas 19–22 (Zonas Sombrias)',
    candidateTileIds: ['world_2_0', 'world_2_1', 'world_2_2', 'world_2_m1'],
    dynamicTileRotation: true,
    mechanic: 'shadow_rift',
    mechanicLabel: 'Posição Dinâmica · Fenda Sombria',
    guardianName: 'Sentinela da Fenda Sombria',
    narrativeClue:
      'O ovo de ônix não permanece no mesmo lugar: sua aura muda entre os brejos, bosques de juncos e catacumbas sombrias. Purifique a Fenda Sombria quando encontrá-la.',
    primaryColor: '#9333EA',
    glowColor: '#C084FC',
    requiredAwakenedOthers: 0,
    requiredTotems: 0,
    nestPct: { x: 0.19, y: 0.79 },
  },
  aetherion: {
    dragonId: 'aetherion',
    name: 'Ovo de Aetherion',
    rarityLabel: 'Mítico',
    rarityColor: '#FB7185',
    mapRangeLabel: 'Mapas 23–25 (Zonas Celestiais)',
    candidateTileIds: ['world_0_m2', 'world_1_m2', 'world_2_m2'],
    mechanic: 'celestial_altar',
    mechanicLabel: 'Altar Secreto · Exige 3 Dragões Despertos',
    guardianName: 'Guardião Etéreo do Altar',
    narrativeClue:
      'No observatório caído e no Santuário do Sul, o altar celestial só responde àqueles que já despertaram ao menos três linhagens dracônicas.',
    primaryColor: '#F59E0B',
    glowColor: '#FDE68A',
    requiredAwakenedOthers: 3,
    requiredTotems: 0,
    nestPct: { x: 0.5, y: 0.14 },
  },
};

export const HIDDEN_WORLD_EGG_LIST: HiddenEggWorldDef[] = [
  HIDDEN_WORLD_EGGS.ignar,
  HIDDEN_WORLD_EGGS.glacius,
  HIDDEN_WORLD_EGGS.sylvara,
  HIDDEN_WORLD_EGGS.noxar,
  HIDDEN_WORLD_EGGS.aetherion,
];

/**
 * Determina o tile atual de um ovo escondido.
 * Para Noxar, alterna dinamicamente entre seus esconderijos sombrios a cada janela de 6 horas.
 */
export function resolveActiveEggTileId(
  dragonId: DragonId,
  nowMs: number = Date.now()
): string {
  const def = HIDDEN_WORLD_EGGS[dragonId];
  const validCandidates = def.candidateTileIds.filter((id) => Boolean(WORLD_MAP_BY_ID[id]));
  if (validCandidates.length === 0) return def.candidateTileIds[0];

  if (def.dynamicTileRotation) {
    const slot = Math.floor(nowMs / (6 * 60 * 60 * 1000)) % validCandidates.length;
    return validCandidates[slot];
  }
  return validCandidates[0];
}

export function getHiddenEggForTile(
  tileId: string | null | undefined,
  nowMs: number = Date.now()
): HiddenEggWorldDef | null {
  if (!tileId) return null;
  for (const def of HIDDEN_WORLD_EGG_LIST) {
    const activeTileId = resolveActiveEggTileId(def.dragonId, nowMs);
    if (activeTileId === tileId) {
      return def;
    }
  }
  return null;
}

export function getEggTileDisplayName(tileId: string): string {
  return WORLD_MAP_BY_ID[tileId]?.name ?? tileId;
}

export function getCompassDirectionLabel(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
): string {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle >= -22.5 && angle < 22.5) return 'Leste (→)';
  if (angle >= 22.5 && angle < 67.5) return 'Sudeste (↘)';
  if (angle >= 67.5 && angle < 112.5) return 'Sul (↓)';
  if (angle >= 112.5 && angle < 157.5) return 'Sudoeste (↙)';
  if (angle >= -67.5 && angle < -22.5) return 'Nordeste (↗)';
  if (angle >= -112.5 && angle < -67.5) return 'Norte (↑)';
  if (angle >= -157.5 && angle < -112.5) return 'Noroeste (↖)';
  return 'Oeste (←)';
}

export function countAwakenedDragonsExcluding(
  profile: PlayerProfile,
  excludeDragonId: DragonId
): number {
  return (Object.keys(HIDDEN_WORLD_EGGS) as DragonId[]).filter(
    (id) =>
      id !== excludeDragonId &&
      (profile.campaign.dragons[id]?.unlocked || profile.campaign.eggs[id]?.status === 'hatched')
  ).length;
}
