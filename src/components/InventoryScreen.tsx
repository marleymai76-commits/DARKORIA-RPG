import { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Backpack,
  Check,
  Coins,
  Flame,
  Gem,
  Shield,
  Sparkles,
  Sword,
  Trash2,
} from 'lucide-react';
import { DRAGON_EGGS } from '../data/dragons';
import {
  formatRecommendedHeroesLabel,
  getEquipmentAscendCost,
  getEquipmentDismantleValue,
  getEquipmentEffectiveBonuses,
  getEquipmentUpgradeCost,
  RARITY_META,
  SUBTYPE_LABELS,
} from '../data/equipment';
import { HERO_MAP } from '../data/heroes';
import { MARKET_CATALOG_MAP } from '../data/market';
import { audioEngine } from '../services/audio';
import { getCombinedHeroCombatStats, normalizeEconomyState } from '../services/storage';
import { EquipmentItem, EquipmentSlot, PlayerProfile } from '../types/game';

interface InventoryScreenProps {
  profile: PlayerProfile;
  onEquipItem: (item: EquipmentItem) => void;
  onUnequipSlot: (slot: EquipmentSlot) => void;
  onUpgradeItem: (instanceId: string) => void;
  onAscendItem: (instanceId: string) => void;
  onDismantleItem: (instanceId: string) => void;
  onUseBagItem: (bagItemId: string) => { ok: boolean; message: string };
  onGoToShop: () => void;
  onGoToTreasures: () => void;
  onBack: () => void;
}

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  weapon: 'Arma',
  armor: 'Armadura',
  relic: 'Relíquia',
};

function formatBonuses(item: EquipmentItem): string[] {
  const b = getEquipmentEffectiveBonuses(item);
  const lines: string[] = [];
  if (b.damagePct) lines.push(`+${Math.round(b.damagePct * 100)}% Dano`);
  if (b.maxHpPct) lines.push(`+${Math.round(b.maxHpPct * 100)}% Vida`);
  if (b.attackSpeedPct) lines.push(`+${Math.round(b.attackSpeedPct * 100)}% Vel. Ataque`);
  if (b.moveSpeedPct) lines.push(`+${Math.round(b.moveSpeedPct * 100)}% Movimento`);
  if (b.critChancePct) lines.push(`+${Math.round(b.critChancePct * 100)}% Crítico`);
  if (b.armorPct) lines.push(`+${Math.round(b.armorPct * 100)}% Armadura`);
  return lines;
}

export function InventoryScreen({
  profile,
  onEquipItem,
  onUnequipSlot,
  onUpgradeItem,
  onAscendItem,
  onDismantleItem,
  onUseBagItem,
  onGoToShop,
  onGoToTreasures,
  onBack,
}: InventoryScreenProps) {
  const [filterSlot, setFilterSlot] = useState<'all' | EquipmentSlot | 'bag'>('all');
  const [bagNotice, setBagNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const economy = normalizeEconomyState(profile.economy);
  const hero = HERO_MAP[profile.selectedHeroId];
  const stats = getCombinedHeroCombatStats(profile, profile.selectedHeroId);
  const eggsFoundCount = DRAGON_EGGS.filter(
    (d) => profile.campaign.eggs[d.id].status !== 'not_found'
  ).length;

  const equippedIds = new Set(
    [profile.equipped.weapon, profile.equipped.armor, profile.equipped.relic].filter(Boolean)
  );

  const filteredItems =
    filterSlot === 'bag'
      ? []
      : profile.inventory.filter((item) =>
          filterSlot === 'all' ? true : item.slot === filterSlot
        );

  const bagItems = Object.entries(economy.bag)
    .filter(([, qty]) => qty > 0)
    .map(([id, qty]) => ({ id, qty, def: MARKET_CATALOG_MAP[id] }))
    .filter((entry) => Boolean(entry.def));

  const activeBuffEntries = Object.entries(economy.activePotionBuffs).filter(
    ([, charges]) => (charges ?? 0) > 0
  );

  return (
    <div className="min-h-dvh w-full bg-[#09080E] text-slate-100 flex flex-col">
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
                Inventário e Equipamentos
              </h1>
              <p className="text-xs text-slate-400">
                Bônus aplicados diretamente a {hero.name} durante as partidas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-sm shrink-0">
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-amber-200">
              <Coins className="w-4 h-4 text-amber-400" />
              {profile.coins.toLocaleString('pt-BR')}
            </span>
            <span className="flex items-center gap-1.5 font-mono-num font-bold text-sky-200">
              <Gem className="w-4 h-4 text-sky-400" />
              {profile.crystals.toLocaleString('pt-BR')}
            </span>
          </div>
        </div>
      </header>

      <main className="animate-darkoria-panel-in flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Equipped Loadout & Effective Stats */}
        <section className="lg:col-span-4 space-y-5">
          <div className="bg-[#120F1D] border border-purple-500/25 rounded-2xl p-5">
            <h2 className="font-display text-base font-bold text-amber-200 mb-4">
              Equipamento Ativo ({hero.name})
            </h2>

            <div className="space-y-3">
              {(['weapon', 'armor', 'relic'] as EquipmentSlot[]).map((slot) => {
                const eqId = profile.equipped[slot];
                const item = eqId
                  ? profile.inventory.find((i) => i.instanceId === eqId) ?? null
                  : null;
                const SlotIcon =
                  slot === 'weapon' ? Sword : slot === 'armor' ? Shield : Sparkles;
                const eqStyle = item ? RARITY_META[item.rarity] : null;

                return (
                  <div
                    key={slot}
                    className={`rounded-xl p-[1.5px] transition-shadow ${
                      eqStyle ? `${eqStyle.frameClass} ${eqStyle.glowClass}` : 'bg-purple-500/20'
                    }`}
                  >
                    <div className="rounded-[11px] bg-[#181326] p-3.5">
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                        <span className="flex items-center gap-1.5">
                          <SlotIcon className="w-3.5 h-3.5 text-amber-400" />
                          {SLOT_LABELS[slot]}
                        </span>
                        {item && (
                          <button
                            type="button"
                            onClick={() => {
                              audioEngine.playUiClick();
                              onUnequipSlot(slot);
                            }}
                            className="text-red-300 hover:text-red-200 font-medium cursor-pointer"
                          >
                            Remover
                          </button>
                        )}
                      </div>

                      {item ? (
                        <div>
                          <div className="font-semibold text-sm text-slate-100">
                            {item.name}{' '}
                            <span className="font-mono-num text-xs text-amber-300">
                              Nv.{item.level}
                            </span>
                          </div>
                          {item.enchantment && (
                            <div className="text-[11px] text-purple-300 mt-0.5">
                              ✦ {item.enchantment.label} +{item.enchantment.tier}
                            </div>
                          )}
                          <div className="text-xs text-emerald-300 mt-1">
                            {formatBonuses(item).join(' · ')}
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 italic">
                          Nenhum item equipado neste espaço
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-[#120F1D] border border-purple-500/25 rounded-2xl p-5">
            <h3 className="font-display text-sm font-bold text-amber-200 mb-3">
              Atributos Combinados
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-400">Vida Máxima</span>
                <div className="font-mono-num text-base font-bold text-emerald-300">
                  {stats.maxHp}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Dano</span>
                <div className="font-mono-num text-base font-bold text-red-300">
                  {stats.damage}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Vel. Ataque</span>
                <div className="font-mono-num text-base font-bold text-amber-300">
                  {stats.attackSpeed}/s
                </div>
              </div>
              <div>
                <span className="text-slate-400">Crítico</span>
                <div className="font-mono-num text-base font-bold text-purple-300">
                  {Math.round(stats.critChance * 100)}%
                </div>
              </div>
              <div>
                <span className="text-slate-400">Movimento</span>
                <div className="font-mono-num text-base font-bold text-sky-300">
                  {stats.moveSpeed}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Armadura</span>
                <div className="font-mono-num text-base font-bold text-slate-100">
                  {Math.round(stats.armor * 100)}%
                </div>
              </div>
            </div>

            {activeBuffEntries.length > 0 && (
              <div className="mt-4 pt-3 border-t border-white/10 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  Poções Ativas para a Próxima Batalha
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeBuffEntries.map(([key, charges]) => {
                    const labels: Record<string, string> = {
                      heal: '+15% Vida Máx.',
                      strength: `+${12 * Math.min(5, charges)}% Dano`,
                      speed: '+10% Vel. Atq/Mov',
                      resistance: '+15% Vida/Defesa',
                      mana: '-15% Recarga',
                    };
                    return (
                      <span
                        key={key}
                        className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-semibold text-emerald-200"
                      >
                        {labels[key] ?? key} ({charges}x)
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Backpack Items List */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#141022] border border-purple-500/25 rounded-xl">
              {(['all', 'weapon', 'armor', 'relic', 'bag'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    setFilterSlot(tab);
                    setBagNotice(null);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                    filterSlot === tab
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab === 'bag' && <Backpack className="w-3.5 h-3.5" />}
                  <span>
                    {tab === 'all'
                      ? 'Todos'
                      : tab === 'bag'
                        ? `Mochila (${bagItems.length})`
                        : SLOT_LABELS[tab]}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToTreasures();
                }}
                className="min-h-[36px] px-3.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-purple-500/20 hover:brightness-125 border border-amber-400/50 text-amber-200 text-xs font-display font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Tesouros Ancestrais ({eggsFoundCount}/5 Ovos)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToShop();
                }}
                className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                Mercado &amp; Ferreiro →
              </button>
            </div>
          </div>

          {bagNotice && (
            <div
              className={`rounded-xl px-4 py-2.5 border text-xs font-semibold ${
                bagNotice.ok
                  ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/60 border-red-500/40 text-red-200'
              }`}
            >
              {bagNotice.message}
            </div>
          )}

          {filterSlot === 'bag' ? (
            bagItems.length === 0 ? (
              <div className="bg-[#120F1D] border border-purple-500/20 rounded-2xl p-8 text-center">
                <p className="text-sm text-slate-300">
                  Sua mochila de poções, materiais e itens dracônicos está vazia.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onGoToShop();
                  }}
                  className="mt-4 min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-sm cursor-pointer"
                >
                  Visitar o Mercado de Darkoria
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {bagItems.map(({ id, qty, def }) => {
                  const style = RARITY_META[def.rarity];
                  const isUsable =
                    def.kind === 'potion' ||
                    def.kind === 'recipe' ||
                    id === 'spc_dungeon_key' ||
                    Boolean(def.dragonXpGain) ||
                    Boolean(def.incubationEnergyGain) ||
                    Boolean(def.essenceGrant) ||
                    Boolean(def.fragmentGrant);
                  return (
                    <div
                      key={id}
                      className={`rounded-xl p-[1.5px] ${style.frameClass} ${style.glowClass}`}
                    >
                      <div className="h-full rounded-[11px] bg-gradient-to-b from-[#171228] to-[#110D1D] p-4 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>
                              <strong className={style.textClass}>{style.label}</strong> ·{' '}
                              {def.subLabel}
                            </span>
                            <span className="font-mono-num text-amber-200 font-bold">
                              x{qty}
                            </span>
                          </div>
                          <h3 className="font-display text-base font-bold text-slate-50 mt-1">
                            {def.name}
                          </h3>
                          <p className="text-xs text-slate-400 mt-1">{def.description}</p>
                          <div className="mt-2 text-xs font-semibold text-emerald-300">
                            {def.effectSummary}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-white/10 flex items-center gap-2">
                          {isUsable ? (
                            <button
                              type="button"
                              onClick={() => {
                                const res = onUseBagItem(id);
                                if (res.ok) audioEngine.playChestOpen();
                                else audioEngine.playUiClick();
                                setBagNotice(res);
                              }}
                              className="flex-1 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-extrabold cursor-pointer"
                            >
                              {def.kind === 'potion'
                                ? 'Beber Poção (Próxima Batalha)'
                                : def.kind === 'recipe'
                                  ? 'Aprender Receita'
                                  : id === 'spc_dungeon_key'
                                    ? 'Abrir Cofre Sombrio'
                                    : 'Usar Item'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                onGoToShop();
                              }}
                              className="flex-1 min-h-[38px] rounded-lg bg-[#1E1833] hover:bg-[#292145] border border-purple-500/35 text-slate-200 text-xs font-semibold cursor-pointer"
                            >
                              Usar na Forja do Ferreiro →
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredItems.length === 0 ? (
            <div className="bg-[#120F1D] border border-purple-500/20 rounded-2xl p-8 text-center">
              <p className="text-sm text-slate-300">
                Nenhum equipamento encontrado nesta categoria.
              </p>
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onGoToShop();
                }}
                className="mt-4 min-h-[42px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0812] font-bold text-sm cursor-pointer"
              >
                Ir para o Mercado
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredItems.map((item) => {
                const style = RARITY_META[item.rarity];
                const isEq = equippedIds.has(item.instanceId);
                const upgradeCost = getEquipmentUpgradeCost(item);
                const dismantleVal = getEquipmentDismantleValue(item);
                const ascendCost = getEquipmentAscendCost(item);
                const nextRarityStyle = ascendCost
                  ? RARITY_META[ascendCost.nextRarity]
                  : null;
                const meetsAscendLevel = ascendCost
                  ? item.level >= ascendCost.requiredLevel
                  : false;
                const canAffordAscend = ascendCost
                  ? profile.coins >= ascendCost.coins &&
                    profile.crystals >= ascendCost.crystals &&
                    (profile.campaign.ancestralFragments ?? 0) >= ascendCost.fragments
                  : false;

                return (
                  <div
                    key={item.instanceId}
                    className={`rounded-xl p-[1.5px] transition-all duration-150 ${style.frameClass} ${style.glowClass}`}
                  >
                    <div className="h-full rounded-[11px] bg-gradient-to-b from-[#171228] to-[#110D1D] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-center justify-between text-xs text-slate-400">
                          <span>
                            <strong className={style.textClass}>{style.label}</strong> ·{' '}
                            {item.subType ? SUBTYPE_LABELS[item.subType] : SLOT_LABELS[item.slot]}
                          </span>
                          <span className="font-mono-num text-amber-300 font-semibold">
                            Nv.{item.level}
                          </span>
                        </div>

                        <h3 className="font-display text-base font-bold text-slate-50 mt-1">
                          {item.name}
                        </h3>
                        {item.enchantment && (
                          <div className="text-[11px] font-semibold text-purple-300 mt-0.5">
                            ✦ {item.enchantment.label} +{item.enchantment.tier}
                          </div>
                        )}
                        <p className="text-xs text-slate-400 mt-1">{item.description}</p>

                        <div className="mt-2.5 text-xs font-semibold text-emerald-300">
                          {formatBonuses(item).join(' · ')}
                        </div>
                        <div className="mt-1 text-[11px] font-semibold text-amber-200/90">
                          {formatRecommendedHeroesLabel(item)}
                        </div>
                      </div>

                      <div className="space-y-2 pt-3 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          {isEq ? (
                            <span className="flex-1 min-h-[38px] rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
                              <Check className="w-3.5 h-3.5" />
                              Equipado
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playUiClick();
                                onEquipItem(item);
                              }}
                              className="flex-1 min-h-[38px] rounded-lg bg-amber-500 hover:bg-amber-400 text-[#0B0812] text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              Equipar
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={profile.coins < upgradeCost}
                            onClick={() => {
                              audioEngine.playUiClick();
                              onUpgradeItem(item.instanceId);
                            }}
                            title="Aprimorar nível do equipamento"
                            className="min-h-[38px] px-3 rounded-lg bg-[#1E1833] hover:bg-[#292145] disabled:opacity-40 border border-purple-500/35 text-slate-100 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            <ArrowUpCircle className="w-3.5 h-3.5 text-amber-400" />
                            <span>Nv.+1 ({upgradeCost})</span>
                          </button>

                          {!isEq && !item.isQuestUnique && (
                            <button
                              type="button"
                              onClick={() => {
                                audioEngine.playCoinPickup();
                                onDismantleItem(item.instanceId);
                              }}
                              title={`Vender / Desmontar por +${dismantleVal} ouro`}
                              className="min-h-[38px] px-2.5 rounded-lg bg-red-950/50 hover:bg-red-900/60 border border-red-500/30 text-red-200 text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span className="font-mono-num">+{dismantleVal}</span>
                            </button>
                          )}
                        </div>

                        {/* Forja de Ascensão de Raridade (7 Níveis) */}
                        {ascendCost && nextRarityStyle && (
                          <button
                            type="button"
                            disabled={!meetsAscendLevel || !canAffordAscend}
                            onClick={() => {
                              audioEngine.playChestOpen();
                              onAscendItem(item.instanceId);
                            }}
                            className={`w-full min-h-[36px] px-3 rounded-lg border text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                              meetsAscendLevel && canAffordAscend
                                ? 'bg-gradient-to-r from-amber-500/20 via-purple-500/20 to-sky-500/20 hover:brightness-125 border-amber-400/60 text-amber-100 cursor-pointer'
                                : 'bg-[#171226] border-white/10 text-slate-400 cursor-not-allowed opacity-75'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span>
                                Ascender →{' '}
                                <strong className={nextRarityStyle.textClass}>
                                  {nextRarityStyle.label}
                                </strong>
                              </span>
                            </span>
                            {!meetsAscendLevel ? (
                              <span className="font-mono-num text-[11px] text-amber-300/80">
                                Requer Nv.{ascendCost.requiredLevel}
                              </span>
                            ) : (
                              <span className="font-mono-num text-[11px] flex items-center gap-1.5">
                                <span className="text-amber-300">{ascendCost.coins}o</span>
                                <span className="text-sky-300">{ascendCost.crystals}c</span>
                                {ascendCost.fragments > 0 && (
                                  <span className="text-teal-300">{ascendCost.fragments}f</span>
                                )}
                              </span>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
