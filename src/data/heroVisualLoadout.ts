import { ENCHANTMENT_COLORS, RARITY_META } from './equipment';
import type {
  EquipmentItem,
  EquipmentSlot,
  EquipmentSubType,
  EquippedLoadout,
  ItemRarity,
} from '../types/game';

/**
 * Resumo visual do equipamento vestido, consumido pelos palcos 3D.
 *
 * Mora em `data/` (e não em `game/three/realisticAnatomy3d`) de propósito:
 * o menu principal precisa resolver o loadout sem importar o Three.js,
 * senão a engine 3D inteira entra no chunk inicial do jogo.
 * `realisticAnatomy3d` re-exporta estes símbolos por compatibilidade.
 */
export interface EquippedSlotVisual {
  slot: EquipmentSlot;
  name: string;
  rarity: ItemRarity;
  rarityOrder: number;
  rarityHex: number;
  subType?: EquipmentSubType;
  level: number;
  enchantmentHex?: number;
  enchantmentTier?: number;
}

export interface HeroVisualLoadout {
  weapon: EquippedSlotVisual | null;
  armor: EquippedSlotVisual | null;
  helm: EquippedSlotVisual | null;
  boots: EquippedSlotVisual | null;
  amulet: EquippedSlotVisual | null;
  relic: EquippedSlotVisual | null;
}

/** Converte '#RRGGBB' para o número 0xRRGGBB (equivalente a THREE.Color.getHex). */
function cssHexToNumber(cssHex: string): number {
  return parseInt(cssHex.replace('#', ''), 16);
}

function toSlotVisual(
  slot: EquipmentSlot,
  itemId: string | null | undefined,
  byId: Map<string, EquipmentItem>
): EquippedSlotVisual | null {
  if (!itemId) return null;
  const item = byId.get(itemId);
  if (!item) return null;
  const rMeta = RARITY_META[item.rarity] ?? RARITY_META.comum;
  const rarityHex = cssHexToNumber(rMeta.color);
  const enchHexStr = item.enchantment
    ? ENCHANTMENT_COLORS[item.enchantment.element]
    : undefined;
  return {
    slot,
    name: item.name,
    rarity: item.rarity,
    rarityOrder: rMeta.order,
    rarityHex,
    subType: item.subType,
    level: item.level ?? 1,
    enchantmentHex: enchHexStr ? cssHexToNumber(enchHexStr) : undefined,
    enchantmentTier: item.enchantment?.tier,
  };
}

export function resolveHeroVisualLoadout(
  equipped?: EquippedLoadout | null,
  inventory?: EquipmentItem[] | null
): HeroVisualLoadout | null {
  if (!equipped || !Array.isArray(inventory)) return null;
  const byId = new Map<string, EquipmentItem>();
  for (let i = 0; i < inventory.length; i++) {
    const item = inventory[i];
    if (item && item.instanceId) {
      byId.set(item.instanceId, item);
    }
  }
  return {
    weapon: toSlotVisual('weapon', equipped.weapon, byId),
    armor: toSlotVisual('armor', equipped.armor, byId),
    helm: toSlotVisual('helm', equipped.helm, byId),
    boots: toSlotVisual('boots', equipped.boots, byId),
    amulet: toSlotVisual('amulet', equipped.amulet, byId),
    relic: toSlotVisual('relic', equipped.relic, byId),
  };
}
