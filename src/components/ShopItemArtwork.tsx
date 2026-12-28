import React from 'react';
import type { EquipmentItem, EquipmentSlot, ItemRarity, MarketCategory } from '../types/game';
import { REWARD_ART } from '../data/rewardArt';
import { ITEM_TYPE_ART } from '../data/itemTypeArt';
import { ITEM_ICONS } from '../data/itemIcons';
import { skinArtFor } from '../data/skinArt';
import { SkinArtwork } from './SkinArtwork';

interface ShopItemArtworkProps {
  id: string;
  name: string;
  category?:
    | MarketCategory
    | 'chest_hunter'
    | 'chest_arcane'
    | 'exchange'
    | 'crystal_pack'
    | 'starter_pack'
    | 'season_pass'
    | 'hero_skin'
    | 'mount'
    | 'vfx'
    | 'convenience'
    | 'event_treasure'
  | 'cloak'
  | 'pants'
  | 'amulet'
  | 'ring'
  | 'key'
  | 'scale'
  | 'essence'
  | 'stone'
  | 'seal'
  | 'herb'
  | 'leather';
  subLabel?: string;
  rarity: ItemRarity;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  templateId?: string;
  slot?: EquipmentSlot;
  subType?: string;
  equipmentItem?: EquipmentItem;
}

const RARITY_PALETTE: Record<
  ItemRarity,
  { bgTop: string; bgMid: string; bgBot: string; primary: string; secondary: string; glow: string }
> = {
  comum: {
    bgTop: '#3a3847',
    bgMid: '#2b2938',
    bgBot: '#1d1b28',
    primary: '#a1a1aa',
    secondary: '#e4e4e7',
    glow: 'rgba(161,161,170,0.22)',
  },
  incomum: {
    bgTop: '#1d4a38',
    bgMid: '#17382c',
    bgBot: '#10261f',
    primary: '#34d399',
    secondary: '#a7f3d0',
    glow: 'rgba(52,211,153,0.34)',
  },
  raro: {
    bgTop: '#1e4066',
    bgMid: '#18304e',
    bgBot: '#102138',
    primary: '#38bdf8',
    secondary: '#bae6fd',
    glow: 'rgba(56,189,248,0.40)',
  },
  epico: {
    bgTop: '#4a2472',
    bgMid: '#381b58',
    bgBot: '#26123e',
    primary: '#c084fc',
    secondary: '#f3e8ff',
    glow: 'rgba(192,132,252,0.46)',
  },
  lendario: {
    bgTop: '#5c3810',
    bgMid: '#472b0e',
    bgBot: '#2e1c0a',
    primary: '#f59e0b',
    secondary: '#fde68a',
    glow: 'rgba(245,158,11,0.50)',
  },
  mitico: {
    bgTop: '#641631',
    bgMid: '#4d1026',
    bgBot: '#340b1a',
    primary: '#fb7185',
    secondary: '#fecdd3',
    glow: 'rgba(251,113,133,0.52)',
  },
  ancestral: {
    bgTop: '#4d3d0e',
    bgMid: '#3a2d0c',
    bgBot: '#271e08',
    primary: '#facc15',
    secondary: '#fef9c3',
    glow: 'rgba(250,204,21,0.55)',
  },
};

type MotifKey =
  | 'sword'
  | 'daggers'
  | 'bow'
  | 'staff'
  | 'greatsword'
  | 'helm'
  | 'chestplate'
  | 'boots'
  | 'shield'
  | 'gauntlets'
  | 'relic'
  | 'potion'
  | 'ore'
  | 'dragon'
  | 'scroll'
  | 'chest'
  | 'exchange'
  | 'crystal_pack'
  | 'starter_pack'
  | 'season_pass'
  | 'hero_skin'
  | 'mount'
  | 'vfx'
  | 'convenience'
  | 'event_treasure'
  | 'cloak'
  | 'pants'
  | 'amulet'
  | 'ring'
  | 'key'
  | 'scale'
  | 'essence'
  | 'stone'
  | 'seal'
  | 'herb'
  | 'leather';

export function resolveMotif(
  category: ShopItemArtworkProps['category'],
  subLabel = '',
  name = '',
  templateId = '',
  slot?: EquipmentSlot,
  subType = ''
): MotifKey {
  if (category === 'chest_hunter' || category === 'chest_arcane') return 'chest';
  if (category === 'exchange') return 'exchange';
  if (category === 'crystal_pack') return 'crystal_pack';
  if (category === 'starter_pack') return 'starter_pack';
  if (category === 'season_pass') return 'season_pass';
  if (category === 'hero_skin') return 'hero_skin';
  if (category === 'mount') return 'mount';
  if (category === 'vfx') return 'vfx';
  if (category === 'convenience') return 'convenience';
  if (category === 'event_treasure') return 'event_treasure';

  const idText = `${templateId} ${subType}`.toLowerCase();
  const text = `${subLabel} ${name} ${idText}`.toLowerCase();

  // Nome manda: o desenho tem que ser o do produto (2026-12-28).
  if (text.includes('adaga')) return 'daggers';
  if (text.includes('espada') || text.includes('lâmina') || text.includes('presa') || text.includes('ceifadora')) return 'sword';
  if (text.includes('arco') || text.includes('besta')) return 'bow';
  if (text.includes('cajado') || text.includes('cetro') || text.includes('varinha')) return 'staff';
  if (text.includes('montante') || text.includes('machado') || text.includes('martelo') || text.includes('lança')) return 'greatsword';
  if (text.includes('escudo') || text.includes('broquel') || text.includes('égide')) return 'shield';
  if (text.includes('capacete') || text.includes('elmo') || text.includes('coroa') || text.includes('capuz') || text.includes('visor') || text.includes('diadema')) return 'helm';
  if (text.includes('calça') || text.includes('greva')) return 'pants';
  if (text.includes('bota') || text.includes('sabatons')) return 'boots';
  if (text.includes('luva') || text.includes('manopla')) return 'gauntlets';
  if (text.includes('manto') || text.includes('capa')) return 'cloak';
  if (text.includes('pingente') || text.includes('colar') || text.includes('medalhão') || text.includes('amuleto')) return 'amulet';
  if (text.includes('anel')) return 'ring';
  if (text.includes('chave')) return 'key';
  if (text.includes('escama')) return 'scale';
  if (text.includes('selo')) return 'seal';
  if (text.includes('pedra de encantamento') || text.includes('liga de forja') || text.includes('minério') || text.includes('fragmento') || text.includes('núcleo')) return 'stone';
  if (text.includes('essência') || text.includes('catalisador') || text.includes('néctar')) return 'essence';
  if (text.includes('erva') || text.includes('semente')) return 'herb';
  if (text.includes('couro')) return 'leather';
  if (text.includes('olho') || text.includes('coração') || text.includes('relíquia') || text.includes('talismã')) return 'relic';
  if (text.includes('peitoral') || text.includes('couraça') || text.includes('armadura') || text.includes('gibão')) return 'chestplate';

  // Direct templateId / subType mappings for equipment items
  if (idText.includes('eye') || idText.includes('rel_') || slot === 'relic') return 'relic';
  if (idText.includes('amulet') || slot === 'amulet') return 'amulet';
  if (idText.includes('drakor') || idText.includes('greatsword') || idText.includes('axe') || idText.includes('hammer') || idText.includes('spear')) return 'greatsword';
  if (idText.includes('dagger') || text.includes('adaga')) return 'daggers';
  if (idText.includes('bow') || text.includes('arco') || text.includes('besta')) return 'bow';
  if (idText.includes('staff') || idText.includes('wand') || text.includes('cajado') || text.includes('cetro') || text.includes('varinha') || text.includes('orbe')) return 'staff';
  if (idText.includes('shield') || text.includes('escudo') || text.includes('broquel') || text.includes('égide')) return 'shield';
  if (idText.includes('helm') || slot === 'helm' || text.includes('capacete') || text.includes('elmo') || text.includes('coroa') || text.includes('capuz')) return 'helm';
  if (idText.includes('boot') || slot === 'boots' || text.includes('bota') || text.includes('greva')) return 'boots';
  if (idText.includes('glove') || idText.includes('gauntlet') || text.includes('luva') || text.includes('manopla') || text.includes('braça')) return 'gauntlets';
  if (idText.includes('cuirass') || idText.includes('chestplate') || slot === 'armor') return 'chestplate';
  if (idText.includes('sword') || slot === 'weapon' || category === 'weapons') return 'sword';

  if (text.includes('duas mãos') || text.includes('machado') || text.includes('martelo') || text.includes('montante') || text.includes('lança')) return 'greatsword';
  if (text.includes('anel') || text.includes('amuleto') || text.includes('relíquia') || text.includes('talismã')) return 'relic';
  if (category === 'armor') return 'chestplate';

  if (category === 'potions' || text.includes('poção') || text.includes('elixir') || text.includes('frasco')) return 'potion';
  if (category === 'dragons' || text.includes('dragão') || text.includes('essência') || text.includes('ovo') || text.includes('escama')) return 'dragon';
  if (category === 'materials' || text.includes('cristal')) return 'ore';
  if (text.includes('baú') || text.includes('cofre') || text.includes('caixa')) return 'chest';
  if (text.includes('pergaminho') || text.includes('chave') || text.includes('receita') || text.includes('encant')) return 'scroll';
  return 'relic';
}

function renderMotif(motif: MotifKey, primary: string, secondary: string, gradId: string) {
  switch (motif) {
    case 'sword':
      return (
        <g transform="rotate(-38 60 60)">
          <path d="M56 14 L60 6 L64 14 L65 72 L55 72 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="1.2" />
          <line x1="60" y1="14" x2="60" y2="69" stroke={secondary} strokeOpacity="0.65" strokeWidth="1.3" />
          <path d="M40 72 L80 72 L76 79 L64 78 L60 83 L56 78 L44 79 Z" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <rect x="57" y="79" width="6" height="22" rx="2" fill="#2a1d1f" stroke={primary} strokeWidth="1" />
          <circle cx="60" cy="104" r="5" fill={primary} stroke={secondary} strokeWidth="1.2" />
        </g>
      );
    case 'greatsword':
      return (
        <g transform="rotate(-32 60 60)">
          <path d="M51 12 L60 4 L69 12 L71 68 L49 68 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="1.4" />
          <path d="M57 18 L60 12 L63 18 L63 62 L57 62 Z" fill={secondary} fillOpacity="0.3" />
          <path d="M35 66 L85 66 L78 76 L64 75 L60 82 L56 75 L42 76 Z" fill={primary} stroke={secondary} strokeWidth="1.3" />
          <rect x="56" y="77" width="8" height="25" rx="2" fill="#231618" stroke={primary} strokeWidth="1.2" />
          <polygon points="60,100 66,106 60,112 54,106" fill={secondary} stroke={primary} strokeWidth="1.2" />
        </g>
      );
    case 'daggers':
      return (
        <g>
          <g transform="translate(-14,2) rotate(-32 60 60)">
            <path d="M56 26 L60 16 L64 26 L65 68 L55 68 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="1.1" />
            <path d="M46 68 L74 68 L70 73 L50 73 Z" fill={primary} stroke={secondary} strokeWidth="1" />
            <rect x="57.5" y="73" width="5" height="16" rx="2" fill="#231618" stroke={primary} strokeWidth="1" />
          </g>
          <g transform="translate(14,2) rotate(32 60 60)">
            <path d="M56 26 L60 16 L64 26 L65 68 L55 68 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="1.1" />
            <path d="M46 68 L74 68 L70 73 L50 73 Z" fill={primary} stroke={secondary} strokeWidth="1" />
            <rect x="57.5" y="73" width="5" height="16" rx="2" fill="#231618" stroke={primary} strokeWidth="1" />
          </g>
        </g>
      );
    case 'bow':
      return (
        <g transform="rotate(-18 60 60)">
          <path d="M46 14 Q86 60 46 106" fill="none" stroke={`url(#${gradId})`} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M46 14 Q80 60 46 106" fill="none" stroke={secondary} strokeWidth="1.2" strokeLinecap="round" opacity="0.7" />
          <line x1="46" y1="15" x2="46" y2="105" stroke={secondary} strokeWidth="1.4" opacity="0.85" />
          <line x1="22" y1="60" x2="86" y2="60" stroke={secondary} strokeWidth="2.2" />
          <polygon points="92,60 81,54 84,60 81,66" fill={primary} stroke={secondary} strokeWidth="1" />
        </g>
      );
    case 'staff':
      return (
        <g transform="rotate(-24 60 60)">
          <rect x="57" y="36" width="6" height="72" rx="3" fill="#2a1d1f" stroke={primary} strokeWidth="1.3" />
          <path d="M44 30 Q60 48 76 30 Q70 10 60 6 Q50 10 44 30 Z" fill="none" stroke={primary} strokeWidth="3.2" />
          <polygon points="60,12 69,24 60,36 51,24" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="1.4" />
          <circle cx="60" cy="24" r="4" fill={secondary} />
        </g>
      );
    case 'shield':
      return (
        <g>
          <path d="M60 12 L94 26 L90 66 Q78 92 60 108 Q42 92 30 66 L26 26 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <path d="M60 20 L86 31 L83 62 Q73 84 60 98 Q47 84 37 62 L34 31 Z" fill="#0c0814" fillOpacity="0.65" stroke={primary} strokeWidth="1.4" />
          <path d="M60 32 L72 52 L60 84 L48 52 Z" fill={primary} fillOpacity="0.8" stroke={secondary} strokeWidth="1.3" />
          <circle cx="60" cy="54" r="5" fill={secondary} />
        </g>
      );
    case 'helm':
      return (
        <g>
          <path d="M32 62 Q32 22 60 16 Q88 22 88 62 L84 86 L68 78 L60 94 L52 78 L36 86 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" />
          <path d="M60 10 L65 24 L60 64 L55 24 Z" fill={secondary} fillOpacity="0.5" />
          <path d="M40 54 L56 58 L56 66 L40 62 Z M80 54 L64 58 L64 66 L80 62 Z" fill="#090611" stroke={primary} strokeWidth="1.2" />
          <circle cx="48" cy="60" r="2.2" fill={secondary} />
          <circle cx="72" cy="60" r="2.2" fill={secondary} />
        </g>
      );
    case 'chestplate':
      return (
        <g>
          <path d="M32 26 L48 18 L60 26 L72 18 L88 26 L96 48 L82 54 L78 96 L60 104 L42 96 L38 54 L24 48 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" />
          <path d="M48 26 L60 36 L72 26 L70 76 L60 92 L50 76 Z" fill="#0d0816" fillOpacity="0.55" stroke={primary} strokeWidth="1.4" />
          <polygon points="60,40 67,52 60,64 53,52" fill={secondary} stroke={primary} strokeWidth="1.2" />
        </g>
      );
    case 'boots':
      return (
        <g>
          <path d="M36 28 L56 28 L58 76 L78 82 Q88 86 86 96 L34 96 L32 82 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" />
          <path d="M36 42 L56 42 M36 58 L57 58" stroke={secondary} strokeWidth="2" opacity="0.65" />
          <polygon points="46,66 54,72 46,78 38,72" fill={secondary} />
        </g>
      );
    case 'gauntlets':
      return (
        <g>
          <path d="M42 26 L78 26 L82 58 L72 92 L48 92 L38 58 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" />
          <line x1="42" y1="48" x2="78" y2="48" stroke={secondary} strokeWidth="1.6" opacity="0.7" />
          <line x1="44" y1="68" x2="76" y2="68" stroke={secondary} strokeWidth="1.6" opacity="0.7" />
          <circle cx="60" cy="37" r="5" fill={secondary} />
        </g>
      );
    case 'potion':
      return (
        <g>
          <rect x="52" y="16" width="16" height="10" rx="2" fill="#5c4033" stroke={secondary} strokeWidth="1.1" />
          <rect x="49" y="25" width="22" height="6" rx="2" fill={primary} stroke={secondary} strokeWidth="1.1" />
          <path d="M51 31 L51 44 L28 76 Q22 92 38 100 L82 100 Q98 92 92 76 L69 44 L69 31 Z" fill="#100a1c" stroke={secondary} strokeWidth="2" />
          <path d="M36 74 Q48 64 60 72 Q72 80 84 74 L89 82 Q89 94 78 96 L42 96 Q31 94 31 82 Z" fill={`url(#${gradId})`} />
          <circle cx="48" cy="82" r="3" fill={secondary} opacity="0.8" />
          <circle cx="68" cy="86" r="2.2" fill={secondary} opacity="0.7" />
          <path d="M40 76 L50 52" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" opacity="0.35" />
        </g>
      );
    case 'dragon':
      return (
        <g>
          <path d="M60 12 Q84 26 90 58 Q92 92 60 104 Q28 92 30 58 Q36 26 60 12 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <path d="M42 42 Q60 54 78 42 M38 64 Q60 78 82 64 M46 84 Q60 92 74 84" fill="none" stroke="#0c0714" strokeWidth="2.4" strokeOpacity="0.65" />
          <path d="M60 24 L69 46 L60 66 L51 46 Z" fill={secondary} fillOpacity="0.85" />
          <circle cx="60" cy="46" r="4" fill={primary} />
        </g>
      );
    case 'ore':
      return (
        <g>
          <polygon points="60,16 86,38 78,86 60,100 38,88 30,44" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" />
          <polygon points="60,16 86,38 62,56 44,36" fill={secondary} fillOpacity="0.38" />
          <polygon points="62,56 86,38 78,86" fill="#090611" fillOpacity="0.4" />
          <polygon points="30,44 44,36 62,56 38,88" fill={primary} fillOpacity="0.28" />
        </g>
      );
    case 'chest':
      return (
        <g>
          <rect x="20" y="42" width="80" height="52" rx="6" fill="#2a1610" stroke={secondary} strokeWidth="2.2" />
          <path d="M18 48 Q22 24 60 24 Q98 24 102 48 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <rect x="20" y="48" width="80" height="8" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <rect x="52" y="44" width="16" height="22" rx="3" fill={secondary} stroke="#1a0d08" strokeWidth="1.5" />
          <circle cx="60" cy="54" r="3.2" fill="#1a0d08" />
          <line x1="34" y1="56" x2="34" y2="94" stroke={primary} strokeWidth="4" opacity="0.85" />
          <line x1="86" y1="56" x2="86" y2="94" stroke={primary} strokeWidth="4" opacity="0.85" />
        </g>
      );
    case 'scroll':
      return (
        <g transform="rotate(-14 60 60)">
          <rect x="34" y="22" width="52" height="72" rx="4" fill="#d6c29f" stroke={primary} strokeWidth="2" />
          <rect x="28" y="16" width="64" height="10" rx="5" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <rect x="28" y="90" width="64" height="10" rx="5" fill={primary} stroke={secondary} strokeWidth="1.4" />
          <path d="M44 42 H76 M44 54 H72 M44 66 H76" stroke="#422a1b" strokeWidth="2.6" strokeLinecap="round" opacity="0.7" />
          <circle cx="60" cy="78" r="7" fill={primary} stroke="#7f1d1d" strokeWidth="2" />
        </g>
      );
    case 'exchange':
      return (
        <g>
          <polygon points="40,26 56,48 40,70 24,48" fill="#38bdf8" stroke="#bae6fd" strokeWidth="2" />
          <circle cx="76" cy="72" r="21" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <circle cx="76" cy="72" r="14" fill="none" stroke="#1a0e05" strokeWidth="1.6" strokeDasharray="4 3" />
          <text x="76" y="78" textAnchor="middle" fill="#1a0e05" fontSize="18" fontWeight="900">G</text>
          <path d="M58 34 Q78 30 82 46" fill="none" stroke={secondary} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="84,50 76,42 86,40" fill={secondary} />
        </g>
      );
    case 'crystal_pack':
      return (
        <g>
          <polygon points="60,14 82,42 74,94 60,106 46,94 38,42" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <polygon points="60,14 82,42 60,60 38,42" fill={secondary} fillOpacity="0.45" />
          <polygon points="28,44 40,62 34,94 20,76" fill={primary} stroke={secondary} strokeWidth="1.5" opacity="0.85" />
          <polygon points="92,44 100,76 86,94 80,62" fill={primary} stroke={secondary} strokeWidth="1.5" opacity="0.85" />
          <circle cx="60" cy="48" r="5" fill={secondary} />
        </g>
      );
    case 'starter_pack':
      return (
        <g>
          <rect x="24" y="46" width="72" height="50" rx="7" fill="#23182a" stroke={secondary} strokeWidth="2.2" />
          <path d="M22 50 Q28 28 60 28 Q92 28 98 50 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <polygon points="60,16 67,30 82,32 71,42 74,56 60,48 46,56 49,42 38,32 53,30" fill={secondary} stroke={primary} strokeWidth="1.3" />
          <rect x="52" y="54" width="16" height="20" rx="3" fill={primary} stroke={secondary} strokeWidth="1.5" />
        </g>
      );
    case 'season_pass':
      return (
        <g>
          <path d="M24 38 L40 54 L60 24 L80 54 L96 38 L88 86 L32 86 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="28" y="84" width="64" height="12" rx="4" fill={primary} stroke={secondary} strokeWidth="1.8" />
          <polygon points="60,48 67,62 60,74 53,62" fill={secondary} />
          <circle cx="24" cy="34" r="5" fill={secondary} />
          <circle cx="60" cy="20" r="6" fill={secondary} />
          <circle cx="96" cy="34" r="5" fill={secondary} />
        </g>
      );
    case 'hero_skin':
      return (
        <g>
          <path d="M28 96 C28 68 42 58 60 58 C78 58 92 68 92 96 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" />
          <circle cx="60" cy="40" r="16" fill="#231c2e" stroke={primary} strokeWidth="2.2" />
          <path d="M44 38 L60 20 L76 38 L68 42 L60 32 L52 42 Z" fill={primary} stroke={secondary} strokeWidth="1.2" />
          <polygon points="60,64 66,76 60,88 54,76" fill={secondary} />
        </g>
      );
    case 'mount':
      return (
        <g>
          <path d="M30 88 C32 64 46 56 54 44 L48 26 L62 32 L72 22 L76 38 C86 44 92 58 88 88 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="64" cy="40" r="3" fill={secondary} />
          <path d="M38 66 Q58 60 76 74" fill="none" stroke={secondary} strokeWidth="2" strokeOpacity="0.7" />
          <path d="M26 92 H94" stroke={primary} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'vfx':
      return (
        <g>
          <circle cx="60" cy="60" r="32" fill="none" stroke={primary} strokeWidth="2.2" strokeDasharray="6 4" />
          <circle cx="60" cy="60" r="20" fill="none" stroke={secondary} strokeWidth="1.6" />
          <path d="M60 16 L66 50 L100 60 L66 70 L60 104 L54 70 L20 60 L54 50 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="1.5" />
          <circle cx="60" cy="60" r="6" fill={secondary} />
        </g>
      );
    case 'convenience':
      return (
        <g>
          <path d="M34 24 H86 L68 56 L86 96 H34 L52 56 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="30" y="18" width="60" height="7" rx="3" fill={primary} stroke={secondary} strokeWidth="1.3" />
          <rect x="30" y="95" width="60" height="7" rx="3" fill={primary} stroke={secondary} strokeWidth="1.3" />
          <polygon points="60,64 72,88 48,88" fill={secondary} fillOpacity="0.65" />
        </g>
      );
    case 'event_treasure':
      return (
        <g>
          <path d="M26 36 L60 18 L94 36 L86 84 L60 102 L34 84 Z" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" strokeLinejoin="round" />
          <polygon points="60,34 75,58 60,82 45,58" fill={secondary} fillOpacity="0.5" stroke={secondary} strokeWidth="1.6" />
          <circle cx="60" cy="58" r="6" fill={primary} />
        </g>
      );
    default: // relic
      return (
        <g>
          <circle cx="60" cy="60" r="30" fill="none" stroke={primary} strokeWidth="3.5" strokeDasharray="8 5" />
          <polygon points="60,18 88,60 60,102 32,60" fill={`url(#${gradId})`} stroke={secondary} strokeWidth="2.2" />
          <polygon points="60,34 74,60 60,86 46,60" fill={secondary} fillOpacity="0.4" />
          <circle cx="60" cy="60" r="8" fill={secondary} />
        </g>
      );
  }
}

export const ShopItemArtwork: React.FC<ShopItemArtworkProps> = ({
  id,
  name,
  category,
  subLabel,
  rarity,
  size = 'md',
  className = '',
  templateId,
  slot,
  subType,
  equipmentItem,
}) => {
  const effectiveRarity = equipmentItem?.rarity ?? rarity;
  const effectiveName = equipmentItem?.name ?? name;
  const effectiveTemplateId = equipmentItem?.templateId ?? templateId ?? id;
  const effectiveSlot = equipmentItem?.slot ?? slot;
  const effectiveSubType = equipmentItem?.subType ?? subType;
  const effectiveCategory =
    category ?? (effectiveSlot === 'weapon' ? 'weapons' : effectiveSlot ? 'armor' : 'special');

  const pal = RARITY_PALETTE[effectiveRarity] ?? RARITY_PALETTE.comum;
  const motif = resolveMotif(
    effectiveCategory,
    subLabel,
    effectiveName,
    effectiveTemplateId,
    effectiveSlot,
    effectiveSubType
  );
  // Pacote 1 de arte pintada (2026-12-28): base dos itens com desenho
  // pintado no lugar do vetor; motivos sem arte própria mantêm o SVG.
  // Arte pintada do TIPO certo (2026-12-28): adaga≠espada, arco≠espada.
  const paintedSrc: string | null =
    motif === 'daggers' ? ITEM_TYPE_ART.adagas
    : motif === 'bow' ? ITEM_TYPE_ART.arco
    : motif === 'staff' ? ITEM_TYPE_ART.cajado
    : motif === 'greatsword' ? ITEM_TYPE_ART.montante
    : motif === 'shield' ? ITEM_TYPE_ART.escudo
    : motif === 'helm' ? ITEM_TYPE_ART.elmo
    : motif === 'boots' ? ITEM_TYPE_ART.botas
    : motif === 'gauntlets' ? ITEM_TYPE_ART.manoplas
    : motif === 'cloak' ? ITEM_TYPE_ART.manto
    : motif === 'amulet' ? ITEM_TYPE_ART.amuleto
    : motif === 'ring' ? ITEM_TYPE_ART.anel
    : motif === 'relic' ? ITEM_TYPE_ART.reliquia
    : motif === 'pants' ? ITEM_TYPE_ART.calcas
    : motif === 'key' ? ITEM_TYPE_ART.chave
    : motif === 'scale' ? ITEM_TYPE_ART.escama
    : motif === 'essence' ? ITEM_TYPE_ART.essencia
    : motif === 'stone' ? ITEM_TYPE_ART.pedra
    : motif === 'seal' ? ITEM_TYPE_ART.selo
    : motif === 'herb' ? ITEM_ICONS.erva_lunar
    : motif === 'leather' ? ITEM_ICONS.couro_dragao
    : motif === 'sword' ? REWARD_ART.espada
    : motif === 'chestplate' ? REWARD_ART.armadura
    : motif === 'potion' ? REWARD_ART.pocao
    : motif === 'chest' || motif === 'starter_pack' || motif === 'event_treasure' ? REWARD_ART.bau
    : motif === 'crystal_pack' || motif === 'ore' ? REWARD_ART.cristal
    : motif === 'dragon' || motif === 'mount' ? REWARD_ART.ovo
    : motif === 'scroll' || motif === 'season_pass' ? REWARD_ART.pergaminho
    : motif === 'exchange' ? REWARD_ART.ouro
    : motif === 'convenience' ? REWARD_ART.ampulheta
    : null;
  // Skin de herói na Loja: arte pintada oficial do herói vestindo as
  // cores da skin (nunca o ícone genérico de pessoa). Rosto e corpo
  // são os da pintura aprovada; a skin muda cor, brilho e aura.
  const skinArt = motif === 'hero_skin' ? skinArtFor(id) : null;
  const safeId = (equipmentItem?.instanceId ?? id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const gradId = `sia_g_${safeId}`;
  const bgId = `sia_bg_${safeId}`;
  const sizeClass =
    size === 'xs'
      ? 'h-10 w-10 rounded-lg'
      : size === 'sm'
        ? 'h-14 w-14'
        : size === 'lg'
          ? 'h-36 w-full'
          : 'h-24 w-full';

  if (skinArt) {
    return (
      <SkinArtwork
        art={skinArt}
        name={effectiveName}
        className={`${sizeClass} ${className}`}
        showTheme={size === 'lg' || size === 'md'}
      />
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-white/25 ${sizeClass} ${className}`}
      style={{
        background: `radial-gradient(circle at 50% 44%, ${pal.glow} 0%, ${pal.bgTop} 46%, ${pal.bgBot} 100%)`,
      }}
    >
      {paintedSrc ? (
        <>
        <div aria-hidden className="absolute inset-0" style={{ background: `radial-gradient(circle at 50% 46%, ${pal.secondary}38 0%, transparent 68%)` }} />
        <img
          src={paintedSrc}
          alt={effectiveName}
          draggable={false}
          className="relative w-full h-full object-contain brightness-[1.22] saturate-[1.12] drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)] select-none"
        />
        </>
      ) : (
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
        role="img"
        aria-label={effectiveName}
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={pal.secondary} />
            <stop offset="52%" stopColor={pal.primary} />
            <stop offset="100%" stopColor={pal.bgTop} />
          </linearGradient>
          <radialGradient id={bgId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={pal.primary} stopOpacity="0.28" />
            <stop offset="100%" stopColor={pal.primary} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle Arcane Halo & Rune Ring */}
        <circle cx="60" cy="60" r="46" fill={`url(#${bgId})`} />
        <circle
          cx="60"
          cy="60"
          r="44"
          fill="none"
          stroke={pal.primary}
          strokeOpacity="0.25"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {renderMotif(motif, pal.primary, pal.secondary, gradId)}

        {/* Corner Sparkles for Rare+ */}
        {(effectiveRarity === 'epico' ||
          effectiveRarity === 'lendario' ||
          effectiveRarity === 'mitico' ||
          effectiveRarity === 'ancestral') && (
          <>
            <path d="M22 24 L24 18 L26 24 L32 26 L26 28 L24 34 L22 28 L16 26 Z" fill={pal.secondary} opacity="0.7" />
            <path d="M96 90 L97.5 85 L99 90 L104 91.5 L99 93 L97.5 98 L96 93 L91 91.5 Z" fill={pal.secondary} opacity="0.65" />
          </>
        )}
      </svg>
      )}
    </div>
  );
};

export const EmptySlotSilhouette: React.FC<{ slot: EquipmentSlot; className?: string }> = ({
  slot,
  className = '',
}) => {
  const motif: MotifKey =
    slot === 'weapon'
      ? 'sword'
      : slot === 'armor'
        ? 'chestplate'
        : slot === 'helm'
          ? 'helm'
          : slot === 'boots'
            ? 'boots'
            : 'relic';
  const gradId = `empty_slot_${slot}`;
  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-dashed border-purple-500/30 bg-[#2a2440]/85 flex items-center justify-center ${className}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full p-2 opacity-30"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
        </defs>
        <circle
          cx="60"
          cy="60"
          r="46"
          fill="none"
          stroke="#a855f7"
          strokeOpacity="0.45"
          strokeWidth="1.2"
          strokeDasharray="4 6"
        />
        {renderMotif(motif, '#64748b', '#94a3b8', gradId)}
      </svg>
    </div>
  );
};
