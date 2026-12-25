import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Check,
  Coins,
  Crown,
  Gem,
  GitBranch,
  Lock,
  PackageOpen,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Wind,
  X,
} from 'lucide-react';
import {
  computeEquipmentStatDelta,
  EQUIPMENT_SLOT_META,
  EQUIPMENT_SLOT_ORDER,
  formatEquipmentBonuses,
  getEquipmentUpgradeCost,
  isItemCompatibleWithSlot,
  MAX_EQUIPMENT_LEVEL,
  RARITY_META,
  SUBTYPE_LABELS,
} from '../data/equipment';
import {
  HERO_TACTICAL_ROLE_LABELS,
  resolveHeroDragonSynergy,
} from '../data/balancedHeroes';
import {
  getHeroEvolutionTier,
  getHeroUpgradeCost,
  getHeroXpForLevel,
  HERO_MAP,
  HERO_MAX_LEVEL,
  HERO_RARITY_META,
  HEROES,
} from '../data/heroes';
import {
  formatBonusSummary,
  getHeroAvailableSkillPoints,
  getHeroSpentSkillPoints,
  getHeroTotalSkillPoints,
  HERO_SKILL_TREES,
  SKILL_BRANCH_LABELS,
} from '../data/progression';
import { audioEngine } from '../services/audio';
import {
  getCombinedHeroCombatStats,
  getEquippedInstanceIds,
  getHeroLoadoutPassives,
} from '../services/storage';
import {
  EquipmentItem,
  EquipmentSlot,
  HeroId,
  PlayerProfile,
  PremiumCategoryId,
  SkillTreeBranch,
} from '../types/game';
import { DEFAULT_PREMIUM_PRODUCTS } from '../data/premiumEconomy';
import type { DiamondMarketSectionTab } from './DiamondMarketModal';
import { HeroAvatar } from './HeroAvatar';
import { LobbyHeroStage3D } from './LobbyHeroStage3D';
import { resolveHeroVisualLoadout } from '../game/three/realisticAnatomy3d';

interface CharacterSelectScreenProps {
  profile: PlayerProfile;
  onSelectHero: (heroId: HeroId) => void;
  onUnlockHero: (heroId: HeroId, currency: 'coins' | 'crystals') => Promise<void> | void;
  onUpgradeHero: (heroId: HeroId) => Promise<void> | void;
  onAllocateSkillNode: (heroId: HeroId, nodeId: string) => void;
  onResetSkillTree: (heroId: HeroId) => void;
  onEquipItem: (item: EquipmentItem, targetSlot?: EquipmentSlot) => void;
  onUnequipSlot: (slot: EquipmentSlot) => void;
  onUpgradeItem: (instanceId: string) => Promise<unknown> | void;
  onOpenInventoryForSlot: (slot: EquipmentSlot) => void;
  onOpenDiamondMarket?: (section?: DiamondMarketSectionTab, category?: PremiumCategoryId) => void;
  onEquipCosmetic?: (
    slot:
      | 'hero_skin'
      | 'weapon_skin'
      | 'armor_skin'
      | 'mount'
      | 'skill_vfx'
      | 'entrance_effect'
      | 'emote'
      | 'collection_aura',
    cosmeticId: string | null,
    heroId?: HeroId
  ) => Promise<void> | void;
  onBack: () => void;
  onPlayNow: () => void;
}

const BRANCH_ORDER: SkillTreeBranch[] = ['ofensiva', 'sobrevivencia', 'maestria'];

function getSlotIcon(slot: EquipmentSlot) {
  switch (slot) {
    case 'weapon':
      return Sword;
    case 'armor':
      return Shield;
    case 'helm':
      return Crown;
    case 'boots':
      return Wind;
    case 'amulet':
      return Gem;
    case 'relic':
    default:
      return Sparkles;
  }
}

export function CharacterSelectScreen({
  profile,
  onSelectHero,
  onUnlockHero,
  onUpgradeHero,
  onAllocateSkillNode,
  onResetSkillTree,
  onEquipItem,
  onUnequipSlot,
  onUpgradeItem,
  onOpenInventoryForSlot,
  onOpenDiamondMarket,
  onEquipCosmetic,
  onBack,
  onPlayNow,
}: CharacterSelectScreenProps) {
  const [inspectId, setInspectId] = useState<HeroId>(profile.selectedHeroId);
  const [inspectorTab, setInspectorTab] = useState<'overview' | 'talents'>('overview');
  const [activeSlotModal, setActiveSlotModal] = useState<EquipmentSlot | null>(null);
  const [busy, setBusy] = useState(false);

  const inspected = HERO_MAP[inspectId];
  const isUnlocked = profile.unlockedHeroes.includes(inspectId);
  const isSelected = profile.selectedHeroId === inspectId;
  const heroLevel = profile.heroLevels[inspectId] ?? 1;
  const isHeroMaxLevel = heroLevel >= HERO_MAX_LEVEL;
  const stats = getCombinedHeroCombatStats(profile, inspectId);
  const passives = getHeroLoadoutPassives(profile);
  const heroDragonSynergy = useMemo(
    () => resolveHeroDragonSynergy(inspectId, profile.campaign.activeDragonId),
    [inspectId, profile.campaign.activeDragonId]
  );
  const upgradeCost = getHeroUpgradeCost(heroLevel);
  const heroTier = getHeroEvolutionTier(heroLevel);
  const heroXpNow = profile.heroXp[inspectId] ?? 0;
  const heroXpNext = getHeroXpForLevel(heroLevel);
  const heroXpPct = isHeroMaxLevel
    ? 100
    : Math.min(100, Math.round((heroXpNow / Math.max(1, heroXpNext)) * 100));
  const visualLoadout = useMemo(
    () => resolveHeroVisualLoadout(profile.equipped, profile.inventory),
    [profile.equipped, profile.inventory]
  );

  const skillNodes = HERO_SKILL_TREES[inspectId];
  const heroTreeRanks = profile.skillTrees?.[inspectId] ?? {};
  const totalSkillPts = getHeroTotalSkillPoints(heroLevel);
  const spentSkillPts = getHeroSpentSkillPoints(profile, inspectId);
  const availableSkillPts = getHeroAvailableSkillPoints(profile, inspectId);

  const equippedIdSet = new Set(getEquippedInstanceIds(profile.equipped));

  const modalSlotMeta = activeSlotModal ? EQUIPMENT_SLOT_META[activeSlotModal] : null;
  const modalEquippedId = activeSlotModal ? profile.equipped[activeSlotModal] : null;
  const modalEquippedItem = modalEquippedId
    ? profile.inventory.find((i) => i.instanceId === modalEquippedId) ?? null
    : null;
  const modalCompatibleItems = activeSlotModal
    ? profile.inventory
        .filter((item) => isItemCompatibleWithSlot(item, activeSlotModal))
        .sort((a, b) => {
          const aEq = a.instanceId === modalEquippedId ? 1 : 0;
          const bEq = b.instanceId === modalEquippedId ? 1 : 0;
          if (aEq !== bEq) return bEq - aEq;
          const rDiff = RARITY_META[b.rarity].order - RARITY_META[a.rarity].order;
          if (rDiff !== 0) return rDiff;
          return b.level - a.level;
        })
    : [];

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-purple-500/20 bg-[#0D0A16] px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onBack();
              }}
              className="min-w-[42px] min-h-[42px] rounded-xl bg-[#181326] border border-purple-500/30 flex items-center justify-center text-slate-200 hover:border-amber-400/50 cursor-pointer"
              aria-label="Voltar ao menu"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-amber-100">
                Heróis de Darkoria
              </h1>
              <p className="text-xs text-slate-400">
                Evolua níveis, equipe seu Loadout de 6 slots e domine talentos individuais
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-sm shrink-0">
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-200">
              <Coins className="w-4 h-4 text-amber-400" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                onOpenDiamondMarket?.('pacotes');
              }}
              title="Abrir Mercado dos Diamantes"
              className="flex items-center gap-1.5 font-mono-num font-bold text-sky-200 px-2.5 py-1 rounded-lg bg-[#140F24] border border-sky-500/35 hover:border-sky-400 cursor-pointer"
            >
              <Gem className="w-4 h-4 text-sky-400" />
              <span data-hud-diamonds="">{profile.crystals.toLocaleString('pt-BR')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 5 Heroes Roster */}
        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 content-start">
          {HEROES.map((hero) => {
            const unlocked = profile.unlockedHeroes.includes(hero.id);
            const active = inspectId === hero.id;
            const equipped = profile.selectedHeroId === hero.id;
            const lvl = profile.heroLevels[hero.id] ?? 1;
            const availPts = unlocked ? getHeroAvailableSkillPoints(profile, hero.id) : 0;
            const rarityMeta = HERO_RARITY_META[hero.rarity];
            const isEpicHero = hero.rarity === 'epico';

            const cardContent = (
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  setInspectId(hero.id);
                }}
                className={`w-full text-left rounded-[11px] p-3 transition-colors flex items-center gap-3.5 cursor-pointer ${
                  isEpicHero
                    ? active
                      ? 'bg-gradient-to-r from-[#22153B] via-[#1B1330] to-[#261822]'
                      : 'bg-gradient-to-r from-[#170F29] via-[#130E22] to-[#1A111D] hover:brightness-110'
                    : active
                      ? 'bg-[#1D1631] border border-amber-400/75'
                      : 'bg-[#131020] border border-purple-500/20 hover:border-purple-400/50'
                }`}
              >
                <div className="relative">
                  <HeroAvatar
                    heroId={hero.id}
                    size="md"
                    className={!unlocked ? 'opacity-60 grayscale-[45%]' : ''}
                  />
                  {!unlocked && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45 rounded-xl">
                      <Lock className="w-5 h-5 text-amber-300" />
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-display font-bold text-base text-slate-50 truncate">
                        {hero.name}
                      </span>
                      <span
                        className={`text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded border shrink-0 ${rarityMeta.badgeClass}`}
                      >
                        {rarityMeta.shortLabel}
                      </span>
                    </div>
                    {equipped ? (
                      <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap">
                        Selecionado
                      </span>
                    ) : unlocked ? (
                      <span className="font-mono-num text-xs text-amber-300 whitespace-nowrap">
                        Nv.{lvl}
                      </span>
                    ) : (
                      <span
                        className={`font-mono-num text-xs whitespace-nowrap ${
                          hero.allowCoinUnlock ? 'text-slate-300' : 'text-amber-300 font-bold'
                        }`}
                      >
                        {hero.allowCoinUnlock
                          ? `${hero.unlockCostCoins.toLocaleString('pt-BR')} ouro`
                          : `${hero.unlockCostCrystals.toLocaleString('pt-BR')} cristais`}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-slate-400 truncate">
                      {hero.role} · {hero.title}
                    </span>
                    {availPts > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 whitespace-nowrap">
                        +{availPts} pt{availPts > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );

            return isEpicHero ? (
              <div
                key={hero.id}
                className={`rounded-xl p-[2px] darkoria-hero-epic-frame ${
                  active ? 'ring-2 ring-amber-300/75' : ''
                }`}
              >
                {cardContent}
              </div>
            ) : (
              <div key={hero.id}>{cardContent}</div>
            );
          })}
        </div>

        {/* Right: Detailed Hero Inspector */}
        <section
          className={`lg:col-span-7 rounded-2xl p-5 sm:p-7 flex flex-col justify-between gap-5 border ${
            inspected.rarity === 'epico'
              ? 'bg-gradient-to-b from-[#1A102B] via-[#120D1F] to-[#150E1E] border-amber-400/60 shadow-[0_0_28px_rgba(168,85,247,0.22)]'
              : 'bg-[#120F1D] border-purple-500/25'
          }`}
        >
          <div>
            <div className="flex flex-col sm:flex-row gap-5 items-stretch">
              <div
                className={`w-full h-[400px] sm:w-[320px] md:w-[348px] sm:h-[430px] shrink-0 rounded-2xl ${
                  inspected.rarity === 'epico' ? 'p-[2px] darkoria-hero-epic-frame' : ''
                }`}
              >
                <LobbyHeroStage3D
                  heroId={inspected.id}
                  accentColor={inspected.accentColor}
                  activeDragonId={profile.campaign.activeDragonId}
                  activeDragonLevel={
                    profile.campaign.activeDragonId
                      ? profile.campaign.dragons[profile.campaign.activeDragonId]?.level ?? 1
                      : 1
                  }
                  equippedLoadout={visualLoadout}
                  showActionControls
                />
              </div>
              <div className="flex-1 min-w-0 text-center sm:text-left flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded border ${HERO_RARITY_META[inspected.rarity].badgeClass}`}
                    >
                      {HERO_RARITY_META[inspected.rarity].label}
                    </span>
                    <span className="text-xs text-amber-300 font-medium">
                      {inspected.role} · {HERO_TACTICAL_ROLE_LABELS[heroDragonSynergy.heroBalance.balance.role]} · Nível {heroLevel}
                    </span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold text-slate-50 mt-1.5">
                    {inspected.name}
                  </h2>
                  <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                    {inspected.description}
                  </p>
                  {isUnlocked && (
                    <div className="mt-3 text-left">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="font-extrabold uppercase tracking-wider px-2 py-0.5 rounded border"
                          style={{ color: heroTier.color, borderColor: `${heroTier.color}66` }}
                        >
                          {heroTier.label}
                        </span>
                        <span className="text-slate-300">
                          {isHeroMaxLevel
                            ? 'Nível máximo alcançado'
                            : `XP ${heroXpNow.toLocaleString('pt-BR')} / ${heroXpNext.toLocaleString('pt-BR')} para o Nv.${heroLevel + 1}` +
                              (heroTier.nextLevel
                                ? ` · próximo patamar no Nv.${heroTier.nextLevel}`
                                : '')}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full rounded-full bg-black/65 overflow-hidden">
                        <div
                          className="h-full transition-all duration-300"
                          style={{ width: `${heroXpPct}%`, backgroundColor: heroTier.color }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Jogue partidas para ganhar XP e subir de nível. O botão Evoluir abaixo é
                        só um atalho com ouro.
                      </p>
                    </div>
                  )}
                  {!isUnlocked && (
                    <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-950/50 border border-purple-400/30 text-[11px] font-semibold text-amber-200">
                      <Lock className="w-3 h-3 text-amber-300 shrink-0" />
                      <span>Desbloqueio: {inspected.unlockMethodLabel}</span>
                    </div>
                  )}
                </div>

                {/* Inspector Mode Switch: Attributes & Loadout vs. Skill Tree */}
                <div className="mt-4 flex items-center gap-1.5 p-1 bg-[#0B0814] border border-purple-500/25 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setInspectorTab('overview');
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      inspectorTab === 'overview'
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5" />
                    <span>Loadout &amp; Skills</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      setInspectorTab('talents');
                    }}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      inspectorTab === 'talents'
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Árvore de Talentos</span>
                    {isUnlocked && availableSkillPts > 0 && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          inspectorTab === 'talents'
                            ? 'bg-[#0B0812] text-amber-300'
                            : 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                        }`}
                      >
                        {availableSkillPts}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {inspectorTab === 'overview' ? (
              <>
                {/* Battle Loadout (6 Slots: 3x2 responsive grid) */}
                <div className="mt-6 pt-5 border-t border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold">
                        <Shield className="w-4 h-4" />
                        <span>
                          Loadout de Batalha ({equippedIdSet.size}/6 Slots Equipados)
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Toque em qualquer slot para equipar, comparar status ou aprimorar itens
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onOpenInventoryForSlot('weapon');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1A142C] hover:bg-[#241C3D] border border-purple-500/35 text-[11px] font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <PackageOpen className="w-3.5 h-3.5 text-amber-400" />
                      <span>Inventário ({profile.inventory.length})</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {EQUIPMENT_SLOT_ORDER.map((slot) => {
                      const meta = EQUIPMENT_SLOT_META[slot];
                      const SlotIcon = getSlotIcon(slot);
                      const eqId = profile.equipped[slot];
                      const item = eqId
                        ? profile.inventory.find((i) => i.instanceId === eqId) ?? null
                        : null;
                      const style = item ? RARITY_META[item.rarity] : null;
                      const bonuses = item ? formatEquipmentBonuses(item) : [];

                      return (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => {
                            audioEngine.playUiClick();
                            setActiveSlotModal(slot);
                          }}
                          className={`text-left rounded-xl p-[1.5px] transition-all cursor-pointer ${
                            style
                              ? `${style.frameClass} ${style.glowClass}`
                              : 'bg-purple-500/20 hover:bg-amber-400/35'
                          }`}
                        >
                          <div className="h-full rounded-[11px] bg-[#161224] hover:bg-[#1B1630] p-2.5 flex flex-col justify-between gap-1.5 min-h-[84px]">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">
                                <SlotIcon className="w-3 h-3 text-amber-400 shrink-0" />
                                <span className="truncate">{meta.shortLabel}</span>
                              </span>
                              {item && (
                                <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-200 shrink-0">
                                  +Nv.{item.level}
                                </span>
                              )}
                            </div>

                            {item ? (
                              <div>
                                <div className="font-semibold text-xs text-slate-100 leading-tight line-clamp-1">
                                  {item.name}
                                </div>
                                <div className="text-[10px] text-emerald-300 mt-1 line-clamp-1">
                                  {bonuses.slice(0, 2).join(' · ')}
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="text-[11px] text-slate-500 italic leading-tight">
                                  {meta.emptyHint}
                                </div>
                                <div className="text-[10px] text-amber-300/75 mt-1">
                                  + Tocar para equipar
                                </div>
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Stats Bars */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-5 border-t border-white/10">
                  <StatRow
                    label="Vida Máxima"
                    value={String(stats.maxHp)}
                    pct={(stats.maxHp / 360) * 100}
                    color="bg-emerald-500"
                  />
                  <StatRow
                    label="Dano Base"
                    value={String(stats.damage)}
                    pct={(stats.damage / 80) * 100}
                    color="bg-red-500"
                  />
                  <StatRow
                    label="Velocidade de Ataque"
                    value={`${stats.attackSpeed}/s`}
                    pct={(stats.attackSpeed / 3.0) * 100}
                    color="bg-amber-400"
                  />
                  <StatRow
                    label="Velocidade de Movimento"
                    value={String(stats.moveSpeed)}
                    pct={(stats.moveSpeed / 340) * 100}
                    color="bg-sky-400"
                  />
                  <StatRow
                    label="Armadura"
                    value={`${Math.round(stats.armor * 100)}%`}
                    pct={(stats.armor / 0.65) * 100}
                    color="bg-slate-300"
                  />
                  <StatRow
                    label="Chance de Crítico"
                    value={`${Math.round(stats.critChance * 100)}%`}
                    pct={stats.critChance * 120}
                    color="bg-rose-400"
                  />
                </div>

                {/* Active Loadout Passives Summary */}
                {(passives.elementalDamagePct > 0 ||
                  passives.cooldownReductionPct > 0 ||
                  passives.hpRegenPerSec > 0 ||
                  passives.dodgeCooldownPct > 0) && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {passives.elementalDamagePct > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 border border-purple-400/35 text-[11px] font-semibold text-purple-200">
                        +{Math.round(passives.elementalDamagePct * 100)}% Poder Elemental
                      </span>
                    )}
                    {passives.cooldownReductionPct > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/35 text-[11px] font-semibold text-sky-200">
                        -{Math.round(passives.cooldownReductionPct * 100)}% Recarga de Skills
                      </span>
                    )}
                    {passives.hpRegenPerSec > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200">
                        +{passives.hpRegenPerSec.toFixed(1)}/s Regeneração
                      </span>
                    )}
                    {passives.dodgeCooldownPct > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/35 text-[11px] font-semibold text-amber-200">
                        -{Math.round(passives.dodgeCooldownPct * 100)}% Recarga Esquiva
                      </span>
                    )}
                  </div>
                )}

                {/* Cosmetic Visual Customization & Mount Appearance (Zero Combat Stats) */}
                {(() => {
                  const pe = profile.premiumEconomy;
                  const ownedIds = new Set(pe?.ownedProductIds ?? []);
                  const unlockedCosmetics = DEFAULT_PREMIUM_PRODUCTS.filter(
                    (p) =>
                      ownedIds.has(p.id) &&
                      ((p.utilityType === 'hero_skin' && (!p.heroId || p.heroId === inspectId)) ||
                        p.utilityType === 'weapon_skin' ||
                        p.utilityType === 'armor_skin' ||
                        p.utilityType === 'mount_appearance' ||
                        p.utilityType === 'skill_vfx' ||
                        p.utilityType === 'entrance_effect')
                  );
                  const eq = pe?.equippedCosmetics;
                  return (
                    <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-display font-bold text-sky-200">
                          <Sparkles className="w-4 h-4 text-sky-400" />
                          <span>Personalização Visual &amp; Montaria (100% Cosmético)</span>
                        </div>
                        {onOpenDiamondMarket && (
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playUiClick();
                              onOpenDiamondMarket('vitrine', 'personagens');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-[11px] font-bold text-sky-200 cursor-pointer"
                          >
                            + Aparências &amp; Montarias
                          </button>
                        )}
                      </div>

                      {unlockedCosmetics.length === 0 ? (
                        <p className="text-[11px] text-slate-400">
                          Desbloqueie skins de herói, visuais de armas/armaduras, montarias temáticas e efeitos especiais no Mercado dos Diamantes.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {unlockedCosmetics.map((cos) => {
                            type CosmeticSlotArg =
                              | 'hero_skin'
                              | 'weapon_skin'
                              | 'armor_skin'
                              | 'mount'
                              | 'skill_vfx'
                              | 'entrance_effect';
                            const slot: CosmeticSlotArg =
                              cos.utilityType === 'mount_appearance'
                                ? 'mount'
                                : (cos.utilityType as CosmeticSlotArg);
                            const isActive =
                              slot === 'hero_skin'
                                ? eq?.heroSkins?.[inspectId] === cos.id
                                : slot === 'weapon_skin'
                                  ? eq?.weaponSkinId === cos.id
                                  : slot === 'armor_skin'
                                    ? eq?.armorSkinId === cos.id
                                    : slot === 'mount'
                                      ? eq?.mountId === cos.id
                                      : slot === 'skill_vfx'
                                        ? eq?.skillVfxId === cos.id
                                        : eq?.entranceEffectId === cos.id;
                            return (
                              <button
                                key={cos.id}
                                type="button"
                                onClick={() => {
                                  if (!onEquipCosmetic) return;
                                  audioEngine.playUiClick();
                                  void onEquipCosmetic(
                                    slot,
                                    isActive ? null : cos.id,
                                    slot === 'hero_skin' ? cos.heroId ?? inspectId : undefined
                                  );
                                }}
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                  isActive
                                    ? 'bg-sky-500/25 border-sky-300 text-sky-100'
                                    : 'bg-[#141022] border-white/10 text-slate-300 hover:border-sky-400/45'
                                }`}
                              >
                                {isActive ? `✓ ${cos.name}` : cos.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Tactical Synergy Passive */}
                <div
                  className={`mt-5 rounded-xl border p-3.5 ${
                    heroDragonSynergy.isFavoredElement
                      ? 'bg-[#1B1530] border-amber-400/50'
                      : 'bg-[#141022] border-purple-500/25'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-display font-bold text-amber-200">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Passiva Tática · {heroDragonSynergy.heroBalance.synergyPassive.name}</span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-300">
                      {heroDragonSynergy.isFavoredElement && heroDragonSynergy.dragonSynergy
                        ? `Ativa com ${heroDragonSynergy.dragonSynergy.name}`
                        : `Elementos: ${heroDragonSynergy.heroBalance.synergyPassive.favoredElements
                            .map((el) => el.toUpperCase())
                            .join(' / ')}`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {heroDragonSynergy.heroBalance.synergyPassive.description}
                  </p>
                </div>

                {/* 4 Combat Skills Grid */}
                <div className="mt-6 pt-5 border-t border-white/10">
                  <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold mb-3">
                    <Sparkles className="w-4 h-4" />
                    <span>Habilidades de Combate (3 Ativas + Suprema)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {inspected.skills.map((sk) => (
                      <div
                        key={sk.id}
                        className="rounded-xl bg-[#181326] border border-purple-500/20 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-display text-xs font-bold"
                            style={{ color: sk.color }}
                          >
                            {sk.slot === 'ultimate' ? 'SUPREMA' : `SKILL ${sk.slot}`} · {sk.name}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-400">
                            {sk.cooldown}s
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {sk.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              /* Skill Tree Panel */
              <div className="mt-6 pt-5 border-t border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#181326] border border-amber-500/25 rounded-xl px-4 py-3">
                  <div>
                    <div className="text-xs text-slate-400">
                      Pontos de Talento ({inspected.name} Nv.{heroLevel})
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono-num text-base font-bold text-amber-300">
                        {availableSkillPts} disponíveis
                      </span>
                      <span className="text-xs text-slate-400 font-mono-num">
                        ({spentSkillPts}/{totalSkillPts} investidos · +1 pt por nível do herói)
                      </span>
                    </div>
                  </div>
                  {isUnlocked && spentSkillPts > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onResetSkillTree(inspected.id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#241B3A] hover:bg-[#2F234B] border border-purple-400/35 text-xs text-slate-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                      <span>Redefinir Grátis</span>
                    </button>
                  )}
                </div>

                {!isUnlocked && (
                  <div className="rounded-xl bg-amber-950/25 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      Desbloqueie {inspected.name} para investir pontos em sua árvore de talentos.
                    </span>
                  </div>
                )}

                <div className="space-y-4">
                  {BRANCH_ORDER.map((branch) => {
                    const branchMeta = SKILL_BRANCH_LABELS[branch];
                    const nodes = skillNodes.filter((n) => n.branch === branch);
                    return (
                      <div key={branch}>
                        <div
                          className={`text-xs font-display font-bold uppercase tracking-wider mb-2 flex items-center gap-1.5 ${branchMeta.color}`}
                        >
                          {branch === 'sobrevivencia' ? (
                            <Shield className="w-3.5 h-3.5" />
                          ) : branch === 'ofensiva' ? (
                            <Swords className="w-3.5 h-3.5" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          <span>Ramo {branchMeta.label}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {nodes.map((node) => {
                            const rank = heroTreeRanks[node.id] ?? 0;
                            const isMaxed = rank >= node.maxRank;
                            const canUpgrade = isUnlocked && !isMaxed && availableSkillPts > 0;
                            const perRankLines = formatBonusSummary(node.bonusesPerRank, 1);
                            const currentLines =
                              rank > 0 ? formatBonusSummary(node.bonusesPerRank, rank) : [];

                            return (
                              <div
                                key={node.id}
                                className={`rounded-xl p-3.5 border flex flex-col justify-between gap-2.5 transition-colors ${
                                  rank > 0
                                    ? `bg-[#1B1530] ${branchMeta.border}`
                                    : 'bg-[#141022] border-purple-500/20'
                                }`}
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-display text-sm font-bold text-slate-50">
                                      {node.name}
                                    </span>
                                    <span className="font-mono-num text-xs font-bold text-amber-300">
                                      {rank}/{node.maxRank}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1 mt-1.5">
                                    {Array.from({ length: node.maxRank }).map((_, idx) => (
                                      <span
                                        key={idx}
                                        className={`h-1.5 flex-1 rounded-full ${
                                          idx < rank ? 'bg-amber-400' : 'bg-white/10'
                                        }`}
                                      />
                                    ))}
                                  </div>

                                  <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                                    {node.description}
                                  </p>
                                  <div className="text-[11px] text-emerald-300 font-semibold mt-1.5">
                                    {rank > 0
                                      ? `Ativo: ${currentLines.join(' · ')}`
                                      : `Por nível: ${perRankLines.join(' · ')}`}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={!canUpgrade}
                                  onClick={() => {
                                    audioEngine.playUiClick();
                                    onAllocateSkillNode(inspected.id, node.id);
                                  }}
                                  className={`w-full min-h-[34px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                                    isMaxed
                                      ? 'bg-emerald-950/60 border border-emerald-500/35 text-emerald-300 cursor-default'
                                      : canUpgrade
                                        ? 'bg-amber-500 hover:bg-amber-400 text-[#0B0812] cursor-pointer'
                                        : 'bg-[#1C1630] border border-white/10 text-slate-500 cursor-not-allowed'
                                  }`}
                                >
                                  {isMaxed ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Nível Máximo</span>
                                    </>
                                  ) : (
                                    <>
                                      <ArrowUpCircle className="w-3.5 h-3.5" />
                                      <span>
                                        Investir 1 Ponto ({perRankLines.join(', ')})
                                      </span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Actions Footer */}
          <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row gap-3">
            {isUnlocked ? (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    if (busy || isHeroMaxLevel) return;
                    setBusy(true);
                    try {
                      audioEngine.playUiClick();
                      await onUpgradeHero(inspected.id);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  disabled={busy || isHeroMaxLevel || profile.coins < upgradeCost}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1C1630] hover:bg-[#271F42] disabled:opacity-45 border border-purple-500/40 text-slate-100 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <ArrowUpCircle className="w-4 h-4 text-amber-400" />
                  <span>
                    {isHeroMaxLevel
                      ? `Nível Máximo (${HERO_MAX_LEVEL})`
                      : `Evoluir Nv.${heroLevel + 1} (${upgradeCost} ouro)`}
                  </span>
                </button>

                {!isSelected ? (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onSelectHero(inspected.id);
                    }}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" />
                    <span>Selecionar {inspected.name}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onPlayNow();
                    }}
                    className="flex-1 min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-red-700 via-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-sm tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>CAÇAR COM {inspected.name}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {inspected.allowCoinUnlock ? (
                  <button
                    type="button"
                    disabled={busy || profile.coins < inspected.unlockCostCoins}
                    onClick={async () => {
                      if (busy) return;
                      setBusy(true);
                      try {
                        audioEngine.playChestOpen();
                        await onUnlockHero(inspected.id, 'coins');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex-1 min-h-[48px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#0B0812] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Coins className="w-4 h-4" />
                    <span>
                      Desbloquear ({inspected.unlockCostCoins.toLocaleString('pt-BR')} ouro)
                    </span>
                  </button>
                ) : (
                  <div className="flex-1 min-h-[48px] px-4 rounded-xl bg-purple-950/50 border border-amber-400/45 text-amber-100 text-xs font-semibold flex items-center justify-center text-center gap-2">
                    <Crown className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>Exclusivo: Passe Premium Nv. 30 ou Cristais (não vendível por Ouro)</span>
                  </div>
                )}
                <button
                  type="button"
                  disabled={busy || profile.crystals < inspected.unlockCostCrystals}
                  onClick={async () => {
                    if (busy) return;
                    setBusy(true);
                    try {
                      audioEngine.playChestOpen();
                      await onUnlockHero(inspected.id, 'crystals');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="flex-1 min-h-[48px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Gem className="w-4 h-4" />
                  <span>
                    Desbloquear ({inspected.unlockCostCrystals.toLocaleString('pt-BR')} cristais)
                  </span>
                </button>
              </>
            )}
          </div>
        </section>
      </main>

      {/* Slot Loadout Picker Modal */}
      {activeSlotModal && modalSlotMeta && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActiveSlotModal(null)}
        >
          <div
            className="w-full sm:max-w-2xl max-h-[88dvh] bg-[#110D1B] border border-amber-400/35 rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 bg-[#161124] flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Slot de Loadout · {modalSlotMeta.roleDesc}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-50">
                  {modalSlotMeta.label}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    const slot = activeSlotModal;
                    setActiveSlotModal(null);
                    onOpenInventoryForSlot(slot);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#221A38] hover:bg-[#2C2248] border border-purple-400/35 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  Abrir no Inventário →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setActiveSlotModal(null);
                  }}
                  className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300 cursor-pointer"
                  aria-label="Fechar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
              {/* Currently Equipped Summary */}
              <div className="rounded-xl bg-[#181326] border border-purple-500/30 p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400 mb-1">
                  <span className="font-semibold text-amber-200">Atualmente Equipado</span>
                  {modalEquippedItem && (
                    <button
                      type="button"
                      onClick={() => {
                        audioEngine.playUiClick();
                        onUnequipSlot(activeSlotModal);
                      }}
                      className="text-red-300 hover:text-red-200 font-semibold cursor-pointer"
                    >
                      Remover do slot
                    </button>
                  )}
                </div>
                {modalEquippedItem ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-100">
                        {modalEquippedItem.name}{' '}
                        <span className="font-mono-num text-xs text-amber-300">
                          Nv.{modalEquippedItem.level}
                        </span>
                      </div>
                      <div className="text-xs text-emerald-300 mt-0.5">
                        {formatEquipmentBonuses(modalEquippedItem).join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        busy ||
                        modalEquippedItem.level >= MAX_EQUIPMENT_LEVEL ||
                        profile.coins < getEquipmentUpgradeCost(modalEquippedItem)
                      }
                      onClick={async () => {
                        if (busy || modalEquippedItem.level >= MAX_EQUIPMENT_LEVEL) return;
                        setBusy(true);
                        try {
                          audioEngine.playUiClick();
                          await onUpgradeItem(modalEquippedItem.instanceId);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-[#231B3B] hover:bg-[#2E244E] disabled:opacity-40 border border-purple-400/40 text-xs font-semibold text-slate-100 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        {modalEquippedItem.level >= MAX_EQUIPMENT_LEVEL
                          ? `Nv. Máx (${MAX_EQUIPMENT_LEVEL})`
                          : `Nv.+1 (${getEquipmentUpgradeCost(modalEquippedItem)})`}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="text-xs text-slate-400 italic">
                    {modalSlotMeta.emptyHint}. Escolha um item compatível abaixo.
                  </div>
                )}
              </div>

              {/* Compatible Items List with Stat Comparison */}
              {modalCompatibleItems.length === 0 ? (
                <div className="rounded-xl bg-[#161224] border border-white/10 p-6 text-center space-y-3">
                  <p className="text-xs text-slate-300">
                    Você ainda não possui itens compatíveis com{' '}
                    <strong className="text-amber-200">{modalSlotMeta.label}</strong> no inventário.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const slot = activeSlotModal;
                      setActiveSlotModal(null);
                      onOpenInventoryForSlot(slot);
                    }}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-bold cursor-pointer"
                  >
                    Ver Inventário / Mercado
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {modalCompatibleItems.map((item) => {
                    const style = RARITY_META[item.rarity];
                    const isHere = item.instanceId === modalEquippedId;
                    const isEquippedElsewhere = !isHere && equippedIdSet.has(item.instanceId);
                    const upCost = getEquipmentUpgradeCost(item);
                    const deltas = isHere
                      ? []
                      : computeEquipmentStatDelta(item, modalEquippedItem);

                    return (
                      <div
                        key={item.instanceId}
                        className={`rounded-xl p-[1.5px] ${style.frameClass}`}
                      >
                        <div className="rounded-[11px] bg-[#161224] p-3.5 flex flex-col gap-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[11px] text-slate-400">
                                <strong className={style.textClass}>{style.label}</strong> ·{' '}
                                {item.subType
                                  ? SUBTYPE_LABELS[item.subType]
                                  : EQUIPMENT_SLOT_META[item.slot].shortLabel}
                                {isEquippedElsewhere && (
                                  <span className="ml-1.5 text-amber-300">
                                    (Equipado em outro slot)
                                  </span>
                                )}
                              </div>
                              <div className="font-display text-sm font-bold text-slate-50 mt-0.5">
                                {item.name}{' '}
                                <span className="font-mono-num text-xs text-amber-300">
                                  Nv.{item.level}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="text-xs text-emerald-300 font-medium">
                            {formatEquipmentBonuses(item).join(' · ')}
                          </div>

                          {/* Stat Comparison Deltas (Green / Red) */}
                          {!isHere && deltas.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              {deltas.map((d) => (
                                <span
                                  key={d.key}
                                  className={`px-2 py-0.5 rounded border font-mono-num text-[11px] font-bold ${
                                    d.direction === 'up'
                                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                                      : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                                  }`}
                                >
                                  {d.text}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                            {isHere ? (
                              <span className="flex-1 min-h-[36px] rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
                                <Check className="w-3.5 h-3.5" />
                                Equipado neste slot
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  audioEngine.playUiClick();
                                  onEquipItem(item, activeSlotModal);
                                }}
                                className="flex-1 min-h-[36px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-bold cursor-pointer"
                              >
                                Equipar em {modalSlotMeta.shortLabel}
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={
                                busy ||
                                item.level >= MAX_EQUIPMENT_LEVEL ||
                                profile.coins < upCost
                              }
                              onClick={async () => {
                                if (busy || item.level >= MAX_EQUIPMENT_LEVEL) return;
                                setBusy(true);
                                try {
                                  audioEngine.playUiClick();
                                  await onUpgradeItem(item.instanceId);
                                } finally {
                                  setBusy(false);
                                }
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#1F1836] hover:bg-[#2A2049] disabled:opacity-40 border border-purple-500/35 text-xs font-semibold text-slate-100 flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                            >
                              <ArrowUpCircle className="w-3.5 h-3.5 text-amber-400" />
                              <span>
                                {item.level >= MAX_EQUIPMENT_LEVEL ? 'Nv. Máx' : `Nv.+1 (${upCost})`}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatRow({
  label,
  value,
  pct,
  color,
}: {
  label: string;
  value: string;
  pct: number;
  color: string;
}) {
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono-num font-bold text-slate-100">{value}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-black/65 overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
        />
      </div>
    </div>
  );
}
