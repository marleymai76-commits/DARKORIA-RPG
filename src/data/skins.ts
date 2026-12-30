import type {
  DragonId,
  HeroId,
  ItemRarity,
  PlayerProfile,
  SkinCollectionState,
} from '../types/game.ts';

/**
 * Skins do DARKORIA — pacote Skins + Passe de Batalha.
 *
 * Regra de ouro (decisão do dono): skin é SÓ visual. Muda cor, brilho e
 * detalhe da armadura/escamas; nunca muda corpo, rosto, tamanho nem
 * qualquer atributo de combate. Não existe campo de poder neste arquivo
 * de propósito — e há teste garantindo isso.
 *
 * Como ganha (tudo jogando, sem compra real e sem caixa de sorte):
 *  - 1 skin por herói nos contratos do Objetivo do dia (100 pontos
 *    acumulados = um dia completo de contratos);
 *  - skins de herói e de dragão nas trilhas do Passe de Batalha
 *    (grátis e premium; o premium é desbloqueado com cristais ganhos
 *    jogando — compra com dinheiro real continua "Em breve");
 *  - as skins premium antigas (Loja de Cristais) continuam valendo
 *    e agora aparecem de verdade no lobby e na batalha;
 *  - fim do passe (nível 30 premium): conjunto raro Soberano da
 *    Temporada 1 para os 5 heróis + Aetherion. Quando a temporada
 *    virar, esse conjunto não volta.
 *
 * Temas casados herói + dragão: Kael Magma + Ignar Magma,
 * Lunara Gelo + Glacius Gelo (e o conjunto Soberano no fim do passe).
 */

export type SkinUnlock =
  | { kind: 'contracts'; points: number }
  | { kind: 'battle_pass'; track: 'free' | 'premium'; level: number }
  | { kind: 'premium_product' }
  /** Ilha dos Cinco Ninhos Vazios: ganha jogando a região do dragão. */
  | { kind: 'ilha_ninhos'; dragonId: DragonId };

export interface HeroSkinDef {
  id: string;
  heroId: HeroId;
  heroName: string;
  name: string;
  theme: string;
  rarity: ItemRarity;
  /** Cor principal do tingimento (armadura/tecido na batalha, brilho no lobby). */
  primaryColor: string;
  /** Cor do detalhe/brilho (emissivo na batalha, aura no lobby). */
  accentColor: string;
  /** Filtro CSS sobre a arte pintada do lobby/perfil (sem deformar a arte). */
  artFilter: string;
  unlock: SkinUnlock;
  /** Texto curto de "como ganhar", mostrado na coleção. */
  howToEarn: string;
  /** Skin rara de fim de temporada: não volta quando a temporada virar. */
  seasonExclusive?: boolean;
  /** Coleção temática (ex.: Juramentos Quebrados, conceito do Claude). */
  collection?: string;
  /** Skin do dragão em par: mesma cor e forma-chave, ganha junto. */
  pairedSkinId?: string;
}

export interface DragonSkinDef {
  id: string;
  dragonId: DragonId;
  dragonName: string;
  name: string;
  theme: string;
  rarity: ItemRarity;
  primaryColor: string;
  accentColor: string;
  unlock: SkinUnlock;
  howToEarn: string;
  seasonExclusive?: boolean;
  collection?: string;
  /** Skin do herói em par: comprar ela libera esta junto. */
  pairedSkinId?: string;
}

export interface EmoteDef {
  id: string;
  name: string;
  symbol: string;
  unlock: SkinUnlock;
  howToEarn: string;
}

const CONTRACT_POINTS_FOR_SKIN = 100;

const contractUnlock: SkinUnlock = {
  kind: 'contracts',
  points: CONTRACT_POINTS_FOR_SKIN,
};
const contractHow =
  'Objetivo do dia: some 100 pontos de contratos das cidades (um dia completo).';

function sovereignHeroSkin(
  heroId: HeroId,
  heroName: string
): HeroSkinDef {
  return {
    id: `skin_${heroId}_soberano_t1`,
    heroId,
    heroName,
    name: `${heroName} — Soberano da Temporada 1`,
    theme: 'Soberano',
    rarity: 'ancestral',
    primaryColor: '#F5D67B',
    accentColor: '#DC2626',
    artFilter: 'sepia(0.35) saturate(1.35) hue-rotate(-12deg) brightness(1.08)',
    unlock: { kind: 'battle_pass', track: 'premium', level: 30 },
    howToEarn:
      'Fim do Passe: nível 30 da trilha premium. Skin rara da Temporada 1 — quando a temporada virar, não volta.',
    seasonExclusive: true,
  };
}

export const HERO_SKINS: HeroSkinDef[] = [
  // --- KAEL ---
  {
    id: 'skin_kael_magma',
    heroId: 'kael',
    heroName: 'Kael',
    name: 'Kael — Magma Vivo',
    theme: 'Magma',
    rarity: 'epico',
    primaryColor: '#7C2D12',
    accentColor: '#F97316',
    artFilter: 'sepia(0.45) saturate(1.6) hue-rotate(-18deg) brightness(1.05)',
    unlock: contractUnlock,
    howToEarn: contractHow,
  },
  {
    id: 'skin_kael_eclipse',
    heroId: 'kael',
    heroName: 'Kael',
    name: 'Kael — Sentinela do Eclipse',
    theme: 'Eclipse',
    rarity: 'epico',
    primaryColor: '#312E81',
    accentColor: '#F59E0B',
    artFilter: 'saturate(1.25) hue-rotate(18deg) brightness(1.02)',
    unlock: { kind: 'battle_pass', track: 'premium', level: 8 },
    howToEarn:
      'Passe de Batalha nível 8 (trilha premium) — ou se você já tinha esta skin do Loja de Cristais.',
  },
  sovereignHeroSkin('kael', 'Kael'),
  // --- LUNARA ---
  {
    id: 'skin_lunara_gelo',
    heroId: 'lunara',
    heroName: 'Lunara',
    name: 'Lunara — Gelo Eterno',
    theme: 'Gelo',
    rarity: 'epico',
    primaryColor: '#155E75',
    accentColor: '#7DD3FC',
    artFilter: 'saturate(1.3) hue-rotate(28deg) brightness(1.12)',
    unlock: contractUnlock,
    howToEarn: contractHow,
  },
  {
    id: 'skin_lunara_nocturne',
    heroId: 'lunara',
    heroName: 'Lunara',
    name: 'Lunara — Caçadora Lunar',
    theme: 'Lunar',
    rarity: 'epico',
    primaryColor: '#0F172A',
    accentColor: '#38BDF8',
    artFilter: 'saturate(1.15) hue-rotate(12deg) brightness(1.06)',
    unlock: { kind: 'battle_pass', track: 'free', level: 12 },
    howToEarn:
      'Passe de Batalha nível 12 (trilha grátis) — ou se você já tinha esta skin do Loja de Cristais.',
  },
  sovereignHeroSkin('lunara', 'Lunara'),
  // --- MORVAN ---
  {
    id: 'skin_morvan_nevoa',
    heroId: 'morvan',
    heroName: 'Morvan',
    name: 'Morvan — Manto da Névoa',
    theme: 'Névoa',
    rarity: 'epico',
    primaryColor: '#134E4A',
    accentColor: '#2DD4BF',
    artFilter: 'saturate(1.35) hue-rotate(42deg) brightness(1.04)',
    unlock: contractUnlock,
    howToEarn: contractHow,
  },
  {
    id: 'skin_morvan_astral',
    heroId: 'morvan',
    heroName: 'Morvan',
    name: 'Morvan — Tecelão do Vazio',
    theme: 'Vazio Astral',
    rarity: 'lendario',
    primaryColor: '#1E1B4B',
    accentColor: '#C084FC',
    artFilter: 'saturate(1.45) hue-rotate(-24deg) brightness(1.05)',
    unlock: { kind: 'battle_pass', track: 'premium', level: 16 },
    howToEarn:
      'Passe de Batalha nível 16 (trilha premium) — ou se você já tinha esta skin do Loja de Cristais.',
  },
  sovereignHeroSkin('morvan', 'Morvan'),
  // --- RYKER ---
  {
    id: 'skin_ryker_veneno',
    heroId: 'ryker',
    heroName: 'Ryker',
    name: 'Ryker — Veneno Esmeralda',
    theme: 'Veneno',
    rarity: 'epico',
    primaryColor: '#14532D',
    accentColor: '#4ADE80',
    artFilter: 'saturate(1.5) hue-rotate(58deg) brightness(1.03)',
    unlock: contractUnlock,
    howToEarn: contractHow,
  },
  {
    id: 'skin_ryker_crimson',
    heroId: 'ryker',
    heroName: 'Ryker',
    name: 'Ryker — Lâmina Rubi',
    theme: 'Rubi',
    rarity: 'raro',
    primaryColor: '#18181B',
    accentColor: '#FB7185',
    artFilter: 'sepia(0.3) saturate(1.55) hue-rotate(-28deg) brightness(1.02)',
    unlock: { kind: 'battle_pass', track: 'free', level: 18 },
    howToEarn:
      'Passe de Batalha nível 18 (trilha grátis) — ou se você já tinha esta skin do Loja de Cristais.',
  },
  sovereignHeroSkin('ryker', 'Ryker'),
  // --- THERON ---
  {
    id: 'skin_theron_amanhecer',
    heroId: 'theron',
    heroName: 'Theron',
    name: 'Theron — Amanhecer Carmesim',
    theme: 'Amanhecer',
    rarity: 'epico',
    primaryColor: '#7F1D1D',
    accentColor: '#FCA5A5',
    artFilter: 'sepia(0.4) saturate(1.5) hue-rotate(-32deg) brightness(1.06)',
    unlock: contractUnlock,
    howToEarn: contractHow,
  },
  {
    id: 'skin_theron_solaris',
    heroId: 'theron',
    heroName: 'Theron',
    name: 'Theron — Bastião Áureo',
    theme: 'Solar',
    rarity: 'lendario',
    primaryColor: '#451A03',
    accentColor: '#FACC15',
    artFilter: 'sepia(0.55) saturate(1.6) hue-rotate(-8deg) brightness(1.1)',
    unlock: { kind: 'battle_pass', track: 'premium', level: 24 },
    howToEarn:
      'Passe de Batalha nível 24 (trilha premium) — ou se você já tinha esta skin do Loja de Cristais.',
  },
  sovereignHeroSkin('theron', 'Theron'),
  // --- COLEÇÃO JURAMENTOS QUEBRADOS (conceito do Claude, 2026-12-28) ---
  // Cada herói em par temático com um dragão: mesma cor e forma-chave.
  // Compra direta na Loja de Cristais, sem caixa de sorte; a skin do
  // dragão em par vem junto. Só visual, nunca poder.
  {
    id: 'skin_kael_cinzas',
    heroId: 'kael',
    heroName: 'Kael',
    name: 'Kael — Regente das Cinzas',
    theme: 'Cinzas',
    rarity: 'lendario',
    primaryColor: '#1C1917',
    accentColor: '#F97316',
    artFilter: 'sepia(0.55) saturate(1.35) hue-rotate(-16deg) brightness(0.98) contrast(1.08)',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: compra direta na Loja de Cristais, sem caixa de sorte. Inclui Ignar — Regente das Cinzas, em par.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'dskin_ignar_cinzas',
  },
  {
    id: 'skin_lunara_eclipse_viuva',
    heroId: 'lunara',
    heroName: 'Lunara',
    name: 'Lunara — Viúva do Eclipse',
    theme: 'Eclipse da Viúva',
    rarity: 'lendario',
    primaryColor: '#111827',
    accentColor: '#A78BFA',
    artFilter: 'saturate(1.2) hue-rotate(14deg) brightness(0.94) contrast(1.1)',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: compra direta na Loja de Cristais, sem caixa de sorte. Inclui Noxar — Eclipse da Viúva, em par.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'dskin_noxar_eclipse_viuva',
  },
  {
    id: 'skin_morvan_sem_nome',
    heroId: 'morvan',
    heroName: 'Morvan',
    name: 'Morvan — Sineiro dos Sem Nome',
    theme: 'Sino dos Sem Nome',
    rarity: 'lendario',
    primaryColor: '#052E16',
    accentColor: '#D6C29F',
    artFilter: 'sepia(0.35) saturate(1.3) hue-rotate(38deg) brightness(0.98)',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: compra direta na Loja de Cristais, sem caixa de sorte. Inclui Sylvara — Sino dos Sem Nome, em par.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'dskin_sylvara_sem_nome',
  },
  {
    id: 'skin_ryker_mare_morta',
    heroId: 'ryker',
    heroName: 'Ryker',
    name: 'Ryker — Corsário da Maré Morta',
    theme: 'Maré Morta',
    rarity: 'lendario',
    primaryColor: '#082F3A',
    accentColor: '#67E8F9',
    artFilter: 'saturate(1.35) hue-rotate(30deg) brightness(1.0) contrast(1.06)',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: compra direta na Loja de Cristais, sem caixa de sorte. Inclui Glacius — Maré Morta, em par.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'dskin_glacius_mare_morta',
  },
  {
    id: 'skin_theron_santo_estilhacado',
    heroId: 'theron',
    heroName: 'Theron',
    name: 'Theron — Santo Estilhaçado',
    theme: 'Santo Estilhaçado',
    rarity: 'mitico',
    primaryColor: '#292524',
    accentColor: '#FDE68A',
    artFilter: 'sepia(0.45) saturate(1.4) hue-rotate(-8deg) brightness(1.05) contrast(1.08)',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: compra direta na Loja de Cristais, sem caixa de sorte. Inclui Aetherion — Santo Estilhaçado, em par.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'dskin_aetherion_santo_estilhacado',
  },
];

export const DRAGON_SKINS: DragonSkinDef[] = [
  {
    id: 'dskin_ignar_magma',
    dragonId: 'ignar',
    dragonName: 'Ignar',
    name: 'Ignar — Magma Vivo',
    theme: 'Magma',
    rarity: 'epico',
    primaryColor: '#431407',
    accentColor: '#FB923C',
    unlock: { kind: 'battle_pass', track: 'premium', level: 5 },
    howToEarn:
      'Passe de Batalha nível 5 (trilha premium). Combina com Kael — Magma Vivo.',
  },
  {
    id: 'dskin_glacius_gelo',
    dragonId: 'glacius',
    dragonName: 'Glacius',
    name: 'Glacius — Gelo Eterno',
    theme: 'Gelo',
    rarity: 'epico',
    primaryColor: '#164E63',
    accentColor: '#A5F3FC',
    unlock: { kind: 'battle_pass', track: 'premium', level: 11 },
    howToEarn:
      'Passe de Batalha nível 11 (trilha premium). Combina com Lunara — Gelo Eterno.',
  },
  {
    id: 'dskin_noxar_vazio',
    dragonId: 'noxar',
    dragonName: 'Noxar',
    name: 'Noxar — Vazio Astral',
    theme: 'Vazio Astral',
    rarity: 'lendario',
    primaryColor: '#2E1065',
    accentColor: '#C084FC',
    unlock: { kind: 'battle_pass', track: 'premium', level: 21 },
    howToEarn: 'Passe de Batalha nível 21 (trilha premium).',
  },
  {
    id: 'dskin_sylvara_aurora',
    dragonId: 'sylvara',
    dragonName: 'Sylvara',
    name: 'Sylvara — Aurora Verde',
    theme: 'Aurora',
    rarity: 'epico',
    primaryColor: '#052E16',
    accentColor: '#86EFAC',
    unlock: { kind: 'battle_pass', track: 'free', level: 25 },
    howToEarn: 'Passe de Batalha nível 25 (trilha grátis).',
  },
  {
    id: 'dskin_aetherion_soberano_t1',
    dragonId: 'aetherion',
    dragonName: 'Aetherion',
    name: 'Aetherion — Soberano da Temporada 1',
    theme: 'Soberano',
    rarity: 'ancestral',
    primaryColor: '#713F12',
    accentColor: '#FDE047',
    unlock: { kind: 'battle_pass', track: 'premium', level: 30 },
    howToEarn:
      'Fim do Passe: nível 30 da trilha premium, junto do conjunto Soberano dos heróis. Não volta na próxima temporada.',
    seasonExclusive: true,
  },
  // --- COLEÇÃO JURAMENTOS QUEBRADOS: dragões em par com os heróis ---
  {
    id: 'dskin_ignar_cinzas',
    dragonId: 'ignar',
    dragonName: 'Ignar',
    name: 'Ignar — Regente das Cinzas',
    theme: 'Cinzas',
    rarity: 'lendario',
    primaryColor: '#1C1917',
    accentColor: '#F97316',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: vem junto com Kael — Regente das Cinzas, compra direta na Loja de Cristais, sem caixa de sorte.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'skin_kael_cinzas',
  },
  {
    id: 'dskin_noxar_eclipse_viuva',
    dragonId: 'noxar',
    dragonName: 'Noxar',
    name: 'Noxar — Eclipse da Viúva',
    theme: 'Eclipse da Viúva',
    rarity: 'lendario',
    primaryColor: '#111827',
    accentColor: '#A78BFA',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: vem junto com Lunara — Viúva do Eclipse, compra direta na Loja de Cristais, sem caixa de sorte.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'skin_lunara_eclipse_viuva',
  },
  {
    id: 'dskin_sylvara_sem_nome',
    dragonId: 'sylvara',
    dragonName: 'Sylvara',
    name: 'Sylvara — Sino dos Sem Nome',
    theme: 'Sino dos Sem Nome',
    rarity: 'lendario',
    primaryColor: '#052E16',
    accentColor: '#D6C29F',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: vem junto com Morvan — Sineiro dos Sem Nome, compra direta na Loja de Cristais, sem caixa de sorte.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'skin_morvan_sem_nome',
  },
  {
    id: 'dskin_glacius_mare_morta',
    dragonId: 'glacius',
    dragonName: 'Glacius',
    name: 'Glacius — Maré Morta',
    theme: 'Maré Morta',
    rarity: 'lendario',
    primaryColor: '#082F3A',
    accentColor: '#67E8F9',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: vem junto com Ryker — Corsário da Maré Morta, compra direta na Loja de Cristais, sem caixa de sorte.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'skin_ryker_mare_morta',
  },
  {
    id: 'dskin_aetherion_santo_estilhacado',
    dragonId: 'aetherion',
    dragonName: 'Aetherion',
    name: 'Aetherion — Santo Estilhaçado',
    theme: 'Santo Estilhaçado',
    rarity: 'mitico',
    primaryColor: '#292524',
    accentColor: '#FDE68A',
    unlock: { kind: 'premium_product' },
    howToEarn:
      'Coleção Juramentos Quebrados: vem junto com Theron — Santo Estilhaçado, compra direta na Loja de Cristais, sem caixa de sorte.',
    collection: 'Juramentos Quebrados',
    pairedSkinId: 'skin_theron_santo_estilhacado',
  },
  // --- ILHA DOS CINCO NINHOS VAZIOS: ganha jogando, só visual ---
  {
    id: 'dskin_ignar_cinza_viva',
    dragonId: 'ignar',
    dragonName: 'Ignar',
    name: 'Ignar — Cinza Viva',
    theme: 'Cinza Viva',
    rarity: 'epico',
    primaryColor: '#1C1917',
    accentColor: '#F97316',
    unlock: { kind: 'ilha_ninhos', dragonId: 'ignar' },
    howToEarn:
      'Ilha dos Cinco Ninhos Vazios: feche a rachadura do fogo na região do Ignar e deposite a Essência no Santuário.',
    collection: 'Cinco Ninhos Vazios',
  },
];

export const BATTLE_PASS_EMOTES: EmoteDef[] = [
  {
    id: 'emote_rugido_dragao',
    name: 'Rugido do Dragão',
    symbol: '🐲',
    unlock: { kind: 'battle_pass', track: 'premium', level: 14 },
    howToEarn: 'Passe de Batalha nível 14 (trilha premium).',
  },
];

export const BATTLE_PASS_TITLE_ID = 'guardiao_da_temporada';
export const BATTLE_PASS_TITLE_NAME = 'Guardião da Temporada';

export const HERO_SKIN_MAP: Record<string, HeroSkinDef> = Object.fromEntries(
  HERO_SKINS.map((s) => [s.id, s])
);
export const DRAGON_SKIN_MAP: Record<string, DragonSkinDef> = Object.fromEntries(
  DRAGON_SKINS.map((s) => [s.id, s])
);
export const EMOTE_MAP: Record<string, EmoteDef> = Object.fromEntries(
  BATTLE_PASS_EMOTES.map((e) => [e.id, e])
);

export function heroSkinsFor(heroId: HeroId): HeroSkinDef[] {
  return HERO_SKINS.filter((s) => s.heroId === heroId);
}
export function dragonSkinsFor(dragonId: DragonId): DragonSkinDef[] {
  return DRAGON_SKINS.filter((s) => s.dragonId === dragonId);
}

export function createDefaultSkinCollection(): SkinCollectionState {
  return {
    ownedHeroSkinIds: [],
    ownedDragonSkinIds: [],
    equippedHeroSkins: {},
    equippedDragonSkins: {},
    ownedEmoteIds: [],
    equippedEmoteId: null,
    ownedTitleIds: [],
    contractPointsLifetime: 0,
  };
}

function cleanIds(raw: unknown, valid: Record<string, unknown>): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((v): v is string => typeof v === 'string' && v in valid))
  );
}

/**
 * Normaliza a coleção e deriva o que o jogador já ganhou por outros
 * caminhos (resgate do passe já feito antes desta atualização, skin
 * premium antiga do Mercado, pontos de contrato acumulados). Assim
 * ninguém perde skin por já ter resgatado o nível antes.
 */
export function normalizeSkinCollection(
  raw: Partial<SkinCollectionState> | undefined | null,
  sources?: {
    claimedFreeLevels?: number[];
    claimedPremiumLevels?: number[];
    premiumOwnedProductIds?: string[];
    legacyEquippedHeroSkins?: Partial<Record<HeroId, string>>;
    legacyEquippedEmoteId?: string | null;
  }
): SkinCollectionState {
  const base = createDefaultSkinCollection();
  const data = raw && typeof raw === 'object' ? raw : base;
  const ownedHero = new Set(cleanIds(data.ownedHeroSkinIds, HERO_SKIN_MAP));
  const ownedDragon = new Set(cleanIds(data.ownedDragonSkinIds, DRAGON_SKIN_MAP));
  const ownedEmotes = new Set(cleanIds(data.ownedEmoteIds, EMOTE_MAP));
  const ownedTitles = new Set(
    Array.isArray(data.ownedTitleIds)
      ? data.ownedTitleIds.filter((v): v is string => typeof v === 'string')
      : []
  );
  const contractPointsLifetime = Math.max(
    0,
    Math.floor(Number(data.contractPointsLifetime) || 0)
  );

  const claimedFree = new Set(sources?.claimedFreeLevels ?? []);
  const claimedPremium = new Set(sources?.claimedPremiumLevels ?? []);
  const premiumOwned = new Set(sources?.premiumOwnedProductIds ?? []);

  const earnedByUnlock = (unlock: SkinUnlock, id: string): boolean => {
    if (unlock.kind === 'contracts') {
      return contractPointsLifetime >= unlock.points;
    }
    if (unlock.kind === 'battle_pass') {
      const claimed = unlock.track === 'free' ? claimedFree : claimedPremium;
      if (claimed.has(unlock.level)) return true;
    }
    // Skin que também era produto premium antigo: quem já tinha, mantém.
    return premiumOwned.has(id);
  };

  for (const skin of HERO_SKINS) {
    if (earnedByUnlock(skin.unlock, skin.id)) ownedHero.add(skin.id);
  }
  for (const skin of DRAGON_SKINS) {
    if (earnedByUnlock(skin.unlock, skin.id)) ownedDragon.add(skin.id);
    // Par temático (Juramentos Quebrados): comprar a skin do herói
    // libera junto a skin do dragão em par, mesma cor e forma-chave.
    if (skin.pairedSkinId && premiumOwned.has(skin.pairedSkinId)) {
      ownedDragon.add(skin.id);
    }
  }
  for (const emote of BATTLE_PASS_EMOTES) {
    if (earnedByUnlock(emote.unlock, emote.id)) ownedEmotes.add(emote.id);
  }
  if (claimedPremium.has(26)) ownedTitles.add(BATTLE_PASS_TITLE_ID);

  const equippedHeroSkins: Partial<Record<HeroId, string | null>> = {};
  const rawEqHero =
    data.equippedHeroSkins && typeof data.equippedHeroSkins === 'object'
      ? data.equippedHeroSkins
      : {};
  for (const heroId of ['kael', 'lunara', 'morvan', 'ryker', 'theron'] as HeroId[]) {
    const candidate =
      rawEqHero[heroId] ?? sources?.legacyEquippedHeroSkins?.[heroId] ?? null;
    const def = candidate ? HERO_SKIN_MAP[candidate] : undefined;
    equippedHeroSkins[heroId] =
      def && def.heroId === heroId && ownedHero.has(def.id) ? def.id : null;
  }

  const equippedDragonSkins: Partial<Record<DragonId, string | null>> = {};
  const rawEqDragon =
    data.equippedDragonSkins && typeof data.equippedDragonSkins === 'object'
      ? data.equippedDragonSkins
      : {};
  for (const dragonId of [
    'ignar',
    'glacius',
    'noxar',
    'sylvara',
    'aetherion',
  ] as DragonId[]) {
    const candidate = rawEqDragon[dragonId] ?? null;
    const def = candidate ? DRAGON_SKIN_MAP[candidate] : undefined;
    equippedDragonSkins[dragonId] =
      def && def.dragonId === dragonId && ownedDragon.has(def.id) ? def.id : null;
  }

  const emoteCandidate = data.equippedEmoteId ?? sources?.legacyEquippedEmoteId ?? null;
  return {
    ownedHeroSkinIds: Array.from(ownedHero),
    ownedDragonSkinIds: Array.from(ownedDragon),
    equippedHeroSkins,
    equippedDragonSkins,
    ownedEmoteIds: Array.from(ownedEmotes),
    equippedEmoteId:
      emoteCandidate && ownedEmotes.has(emoteCandidate) ? emoteCandidate : null,
    ownedTitleIds: Array.from(ownedTitles),
    contractPointsLifetime,
  };
}

/** Coleção do perfil já normalizada com todas as fontes de ganho. */
export function skinCollectionOf(profile: PlayerProfile): SkinCollectionState {
  return normalizeSkinCollection(profile.skins, {
    claimedFreeLevels: profile.battlePass?.claimedFreeLevels,
    claimedPremiumLevels: profile.battlePass?.claimedPremiumLevels,
    premiumOwnedProductIds: profile.premiumEconomy?.ownedProductIds,
    legacyEquippedHeroSkins: profile.premiumEconomy?.equippedCosmetics?.heroSkins,
    legacyEquippedEmoteId: profile.premiumEconomy?.equippedCosmetics?.emoteId,
  });
}

export function getEquippedHeroSkin(
  profile: PlayerProfile,
  heroId: HeroId
): HeroSkinDef | null {
  const id = skinCollectionOf(profile).equippedHeroSkins[heroId];
  return id ? (HERO_SKIN_MAP[id] ?? null) : null;
}

export function getEquippedDragonSkin(
  profile: PlayerProfile,
  dragonId: DragonId
): DragonSkinDef | null {
  const id = skinCollectionOf(profile).equippedDragonSkins[dragonId];
  return id ? (DRAGON_SKIN_MAP[id] ?? null) : null;
}

/** Une duas coleções (local × nuvem × servidor) sem perder nada ganho. */
export function mergeSkinCollections(
  a: Partial<SkinCollectionState> | undefined | null,
  b: Partial<SkinCollectionState> | undefined | null
): SkinCollectionState {
  const left = normalizeSkinCollection(a);
  const right = normalizeSkinCollection(b);
  return normalizeSkinCollection({
    ownedHeroSkinIds: [...left.ownedHeroSkinIds, ...right.ownedHeroSkinIds],
    ownedDragonSkinIds: [...left.ownedDragonSkinIds, ...right.ownedDragonSkinIds],
    equippedHeroSkins: { ...right.equippedHeroSkins, ...left.equippedHeroSkins },
    equippedDragonSkins: {
      ...right.equippedDragonSkins,
      ...left.equippedDragonSkins,
    },
    ownedEmoteIds: [...left.ownedEmoteIds, ...right.ownedEmoteIds],
    equippedEmoteId: left.equippedEmoteId ?? right.equippedEmoteId,
    ownedTitleIds: [...left.ownedTitleIds, ...right.ownedTitleIds],
    contractPointsLifetime: Math.max(
      left.contractPointsLifetime,
      right.contractPointsLifetime
    ),
  });
}

export interface CosmeticGrant {
  heroSkinIds?: string[];
  dragonSkinIds?: string[];
  emoteId?: string;
  titleId?: string;
}

/** Concede cosméticos ao perfil (idempotente: ganhar de novo não duplica). */
export function grantCosmetics(
  profile: PlayerProfile,
  grant: CosmeticGrant
): PlayerProfile {
  const current = skinCollectionOf(profile);
  const next = normalizeSkinCollection({
    ...current,
    ownedHeroSkinIds: [...current.ownedHeroSkinIds, ...(grant.heroSkinIds ?? [])],
    ownedDragonSkinIds: [
      ...current.ownedDragonSkinIds,
      ...(grant.dragonSkinIds ?? []),
    ],
    ownedEmoteIds: grant.emoteId
      ? [...current.ownedEmoteIds, grant.emoteId]
      : current.ownedEmoteIds,
    ownedTitleIds: grant.titleId
      ? [...current.ownedTitleIds, grant.titleId]
      : current.ownedTitleIds,
  });
  return { ...profile, skins: next };
}

/**
 * Pontos novos do Objetivo do dia: acumula na vida e libera as skins de
 * contrato quando cruza os 100 pontos. Retorna as skins recém-ganhas.
 */
export function grantContractPoints(
  profile: PlayerProfile,
  deltaPoints: number
): { profile: PlayerProfile; newHeroSkinIds: string[] } {
  const delta = Math.max(0, Math.floor(deltaPoints));
  const current = skinCollectionOf(profile);
  if (delta <= 0) return { profile, newHeroSkinIds: [] };
  const before = new Set(current.ownedHeroSkinIds);
  const next = normalizeSkinCollection({
    ...current,
    contractPointsLifetime: current.contractPointsLifetime + delta,
  });
  return {
    profile: { ...profile, skins: next },
    newHeroSkinIds: next.ownedHeroSkinIds.filter((id) => !before.has(id)),
  };
}

function syncLegacyHeroSkin(
  profile: PlayerProfile,
  heroId: HeroId,
  skinId: string | null
): PlayerProfile {
  if (!profile.premiumEconomy) return profile;
  const heroSkins = { ...profile.premiumEconomy.equippedCosmetics.heroSkins };
  if (skinId) heroSkins[heroId] = skinId;
  else delete heroSkins[heroId];
  return {
    ...profile,
    premiumEconomy: {
      ...profile.premiumEconomy,
      equippedCosmetics: {
        ...profile.premiumEconomy.equippedCosmetics,
        heroSkins,
      },
    },
  };
}

/** Equipa (ou tira, com null) a skin do herói. Só equipa o que já ganhou. */
export function equipHeroSkin(
  profile: PlayerProfile,
  heroId: HeroId,
  skinId: string | null
): PlayerProfile {
  const current = skinCollectionOf(profile);
  if (skinId !== null) {
    const def = HERO_SKIN_MAP[skinId];
    if (!def || def.heroId !== heroId || !current.ownedHeroSkinIds.includes(skinId)) {
      return profile;
    }
  }
  const next: PlayerProfile = {
    ...profile,
    skins: {
      ...current,
      equippedHeroSkins: { ...current.equippedHeroSkins, [heroId]: skinId },
    },
  };
  return syncLegacyHeroSkin(next, heroId, skinId);
}

export function equipDragonSkin(
  profile: PlayerProfile,
  dragonId: DragonId,
  skinId: string | null
): PlayerProfile {
  const current = skinCollectionOf(profile);
  if (skinId !== null) {
    const def = DRAGON_SKIN_MAP[skinId];
    if (
      !def ||
      def.dragonId !== dragonId ||
      !current.ownedDragonSkinIds.includes(skinId)
    ) {
      return profile;
    }
  }
  return {
    ...profile,
    skins: {
      ...current,
      equippedDragonSkins: { ...current.equippedDragonSkins, [dragonId]: skinId },
    },
  };
}

export function equipEmote(
  profile: PlayerProfile,
  emoteId: string | null
): PlayerProfile {
  const current = skinCollectionOf(profile);
  if (emoteId !== null && !current.ownedEmoteIds.includes(emoteId)) {
    return profile;
  }
  const next: PlayerProfile = {
    ...profile,
    skins: { ...current, equippedEmoteId: emoteId },
  };
  if (!next.premiumEconomy) return next;
  return {
    ...next,
    premiumEconomy: {
      ...next.premiumEconomy,
      equippedCosmetics: {
        ...next.premiumEconomy.equippedCosmetics,
        emoteId,
      },
    },
  };
}
