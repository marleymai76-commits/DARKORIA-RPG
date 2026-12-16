import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Footprints,
  Gem,
  HardHat,
  Heart,
  Lock,
  Shield,
  Sparkles,
  Sword,
  Swords,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  EQUIPMENT_SLOT_META,
  EQUIPMENT_SLOT_ORDER,
  getEquipmentEffectiveBonuses,
  isItemCompatibleWithSlot,
  RARITY_META,
} from '../data/equipment';
import { audioEngine } from '../services/audio';
import {
  getCombinedHeroCombatStats,
  getHeroLoadoutPassives,
} from '../services/storage';
import type {
  EquipmentItem,
  EquipmentSlot,
  HeroId,
  PlayerProfile,
} from '../types/game';
import { ShopItemArtwork } from './ShopItemArtwork';

interface HunterEquipmentPanelProps {
  profile: PlayerProfile;
  heroId: HeroId;
  onEquipItem: (item: EquipmentItem, targetSlot: EquipmentSlot) => void;
  onUnequipSlot: (slot: EquipmentSlot) => void;
}

const SLOT_ICONS: Record<EquipmentSlot, typeof Sword> = {
  weapon: Sword,
  armor: Shield,
  helm: HardHat,
  boots: Footprints,
  amulet: Gem,
  relic: Sparkles,
};

const UPCOMING_EXPANSION_SLOTS: Array<{ id: string; label: string; hint: string }> = [
  { id: 'shoulders', label: 'Ombreiras', hint: 'Em breve' },
  { id: 'gloves', label: 'Luvas', hint: 'Em breve' },
  { id: 'legs', label: 'Calças', hint: 'Em breve' },
  { id: 'offhand', label: 'Mão Secundária', hint: 'Em breve' },
  { id: 'ring_1', label: 'Anel 1', hint: 'Em breve' },
  { id: 'ring_2', label: 'Anel 2', hint: 'Em breve' },
];

const STAT_ROWS: Array<{
  key: 'damagePct' | 'maxHpPct' | 'armorPct' | 'moveSpeedPct' | 'attackSpeedPct' | 'critChancePct' | 'elementalDamagePct' | 'cooldownReductionPct';
  label: string;
  isPct: boolean;
}> = [
  { key: 'damagePct', label: 'Ataque', isPct: true },
  { key: 'maxHpPct', label: 'Vida Máx.', isPct: true },
  { key: 'armorPct', label: 'Defesa', isPct: true },
  { key: 'moveSpeedPct', label: 'Vel. Movimento', isPct: true },
  { key: 'attackSpeedPct', label: 'Vel. Ataque', isPct: true },
  { key: 'critChancePct', label: 'Chance Crítica', isPct: true },
  { key: 'elementalDamagePct', label: 'Dano Elemental', isPct: true },
  { key: 'cooldownReductionPct', label: 'Red. Recarga', isPct: true },
];

function formatPct(val: number): string {
  const pct = Math.round(val * 1000) / 10;
  return `${pct > 0 ? '+' : ''}${pct}%`;
}

export function HunterEquipmentPanel({
  profile,
  heroId,
  onEquipItem,
  onUnequipSlot,
}: HunterEquipmentPanelProps) {
  const [selectedSlot, setSelectedSlot] = useState<EquipmentSlot | null>(null);
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const inventoryById = useMemo(
    () => new Map(profile.inventory.map((i) => [i.instanceId, i])),
    [profile.inventory]
  );

  const combinedStats = useMemo(
    () => getCombinedHeroCombatStats(profile, heroId),
    [profile, heroId]
  );

  const passives = useMemo(() => getHeroLoadoutPassives(profile), [profile]);

  // Transparent combat power derived strictly from the real combined combat stats
  const combatPower = useMemo(() => {
    return Math.round(
      combinedStats.damage * 4.2 +
        combinedStats.maxHp * 0.45 +
        (combinedStats.armor ?? 0) * 8 +
        combinedStats.moveSpeed * 0.6 +
        combinedStats.attackSpeed * 120 +
        combinedStats.critChance * 650
    );
  }, [combinedStats]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const compatibleItems = useMemo(() => {
    if (!selectedSlot) return [];
    return profile.inventory
      .filter((item) => isItemCompatibleWithSlot(item, selectedSlot))
      .sort((a, b) => b.level - a.level);
  }, [profile.inventory, selectedSlot]);

  const currentEquippedForModal = selectedSlot
    ? inventoryById.get(profile.equipped[selectedSlot] ?? '') ?? null
    : null;

  const candidateItem =
    candidateId ? inventoryById.get(candidateId) ?? null : compatibleItems[0] ?? null;

  const currentBonuses = currentEquippedForModal
    ? getEquipmentEffectiveBonuses(currentEquippedForModal)
    : null;
  const candidateBonuses = candidateItem
    ? getEquipmentEffectiveBonuses(candidateItem)
    : null;

  const handleOpenSlot = (slot: EquipmentSlot) => {
    audioEngine.playUiClick();
    setSelectedSlot(slot);
    setCandidateId(profile.equipped[slot] ?? null);
  };

  const handleEquip = (item: EquipmentItem) => {
    if (!selectedSlot) return;
    audioEngine.playUiClick();
    onEquipItem(item, selectedSlot);
    showToast(`${item.name} equipado em ${EQUIPMENT_SLOT_META[selectedSlot].label}!`);
    setSelectedSlot(null);
  };

  const handleUnequip = (slot: EquipmentSlot) => {
    const prev = inventoryById.get(profile.equipped[slot] ?? '');
    audioEngine.playUiClick();
    onUnequipSlot(slot);
    showToast(
      prev
        ? `${prev.name} devolvido ao inventário.`
        : `Espaço ${EQUIPMENT_SLOT_META[slot].label} esvaziado.`
    );
    setSelectedSlot(null);
  };

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] rounded-xl border border-emerald-400/65 bg-[#0c1a14]/95 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-100 shadow-[0_10px_30px_rgba(0,0,0,0.85)] flex items-center gap-2 max-w-[92vw]"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* ATRIBUTOS DO PERSONAGEM */}
      <section className="rounded-2xl border border-amber-400/30 bg-gradient-to-br from-[#140e22] via-[#0e0a18] to-[#090710] p-4 sm:p-5 space-y-4 shadow-[0_10px_28px_rgba(0,0,0,0.5)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-amber-300" />
            <h2 className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-amber-100">
              Atributos do Personagem
            </h2>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200">
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span>Poder {combatPower.toLocaleString('pt-BR')}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-rose-400/25 bg-black/40 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-rose-300 font-semibold">
              <Sword className="w-3.5 h-3.5" />
              <span>Ataque</span>
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-slate-50">
              {Math.round(combinedStats.damage)}
            </div>
          </div>

          <div className="rounded-xl border border-sky-400/25 bg-black/40 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-sky-300 font-semibold">
              <Shield className="w-3.5 h-3.5" />
              <span>Defesa</span>
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-slate-50">
              {Math.round((combinedStats.armor ?? 0) * 100)}%
            </div>
          </div>

          <div className="rounded-xl border border-emerald-400/25 bg-black/40 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
              <Heart className="w-3.5 h-3.5" />
              <span>Vida</span>
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-slate-50">
              {Math.round(combinedStats.maxHp)}
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/25 bg-black/40 p-3">
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300 font-semibold">
              <Wind className="w-3.5 h-3.5" />
              <span>Velocidade</span>
            </div>
            <div className="mt-1 font-mono-num text-lg font-bold text-slate-50">
              {Math.round(combinedStats.moveSpeed)}
            </div>
          </div>
        </div>

        {/* Atributos Especiais */}
        <div className="flex flex-wrap gap-2 text-[11px]">
          <span className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1 text-slate-200">
            Crítico: <strong className="text-amber-200">{Math.round(combinedStats.critChance * 100)}%</strong>
          </span>
          <span className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1 text-slate-200">
            Vel. Ataque: <strong className="text-amber-200">{combinedStats.attackSpeed.toFixed(2)}/s</strong>
          </span>
          <span className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1 text-slate-200">
            Dano Elemental: <strong className="text-purple-200">{formatPct(passives.elementalDamagePct)}</strong>
          </span>
          <span className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1 text-slate-200">
            Red. Recarga: <strong className="text-sky-200">{formatPct(passives.cooldownReductionPct)}</strong>
          </span>
          {passives.hpRegenPerSec > 0 && (
            <span className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1 text-slate-200">
              Regen: <strong className="text-emerald-200">+{passives.hpRegenPerSec}/s</strong>
            </span>
          )}
          {passives.dodgeCooldownPct > 0 && (
            <span className="rounded-md border border-white/10 bg-black/45 px-2.5 py-1 text-slate-200">
              Esquiva: <strong className="text-amber-200">{formatPct(passives.dodgeCooldownPct)}</strong>
            </span>
          )}
        </div>
      </section>

      {/* EQUIPAMENTOS */}
      <section className="rounded-2xl border border-amber-400/30 bg-[#100c1a]/95 p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-amber-300" />
            <h2 className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-amber-100">
              Equipamentos
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Toque em um espaço para equipar ou comparar
          </span>
        </div>

        {/* 6 Real Functional Slots */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {EQUIPMENT_SLOT_ORDER.map((slot) => {
            const meta = EQUIPMENT_SLOT_META[slot];
            const item = inventoryById.get(profile.equipped[slot] ?? '') ?? null;
            const rarity = item ? RARITY_META[item.rarity] : null;
            const Icon = SLOT_ICONS[slot];

            return (
              <button
                key={slot}
                type="button"
                onClick={() => handleOpenSlot(slot)}
                className={`group rounded-2xl border p-3 text-left flex items-center gap-3 transition active:scale-[0.98] cursor-pointer min-h-[78px] ${
                  item && rarity
                    ? `bg-gradient-to-br from-[#1b142c] to-[#0d0a16] ${rarity.borderClass} shadow-[0_6px_18px_rgba(0,0,0,0.45)]`
                    : 'bg-black/45 border-white/15 border-dashed hover:border-amber-400/45'
                }`}
              >
                <div className="w-12 h-12 rounded-xl border border-white/15 bg-[#090710] flex items-center justify-center shrink-0 overflow-hidden">
                  {item ? (
                    <ShopItemArtwork
                      id={item.templateId}
                      name={item.name}
                      rarity={item.rarity}
                      size="sm"
                      className="w-full h-full"
                    />
                  ) : (
                    <Icon className="w-5 h-5 text-slate-500 group-hover:text-amber-300 transition-colors" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                    {meta.label}
                  </div>
                  {item && rarity ? (
                    <>
                      <div className="text-xs sm:text-sm font-bold text-slate-50 truncate">
                        {item.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] mt-0.5">
                        <span className={rarity.textClass}>{rarity.label}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 font-mono-num">Nv. {item.level}</span>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-400 italic mt-0.5">Espaço vazio</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* 6 Upcoming MMORPG Expansion Slots (zero fake stats / preserves save compatibility) */}
        <div className="pt-2 border-t border-white/10 space-y-2">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Espaços de Expansão (Próximas Temporadas)
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {UPCOMING_EXPANSION_SLOTS.map((slot) => (
              <div
                key={slot.id}
                className="rounded-xl border border-white/10 bg-black/30 px-2 py-2.5 flex flex-col items-center justify-center text-center gap-1 opacity-75"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500" />
                <span className="text-[10px] font-semibold text-slate-300 leading-tight">
                  {slot.label}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-slate-500">
                  {slot.hint}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Filtered Inventory / Comparison Modal */}
      {selectedSlot && (
        <div
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/82 p-0 sm:p-4"
          onClick={() => setSelectedSlot(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[86dvh] rounded-t-3xl sm:rounded-3xl border border-amber-400/45 bg-[#110c1e] flex flex-col overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.9)]"
          >
            {/* Header */}
            <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-white/10 bg-[#0b0814]">
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-amber-100">
                  {EQUIPMENT_SLOT_META[selectedSlot].label}
                </h3>
                <p className="text-xs text-slate-400">
                  {compatibleItems.length} item(ns) compatíveis no inventário
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlot(null)}
                className="w-9 h-9 rounded-xl border border-white/15 bg-white/5 flex items-center justify-center text-slate-200 cursor-pointer"
                aria-label="Fechar seleção"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Comparison Box */}
              {(currentEquippedForModal || candidateItem) && (
                <div className="rounded-2xl border border-amber-400/30 bg-black/45 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-slate-400">
                      Atual:{' '}
                      <strong className="text-slate-100">
                        {currentEquippedForModal?.name ?? 'Vazio'}
                      </strong>
                    </span>
                    <span className="text-amber-300">
                      Selecionado:{' '}
                      <strong className="text-amber-100">
                        {candidateItem?.name ?? 'Nenhum'}
                      </strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    {STAT_ROWS.map((row) => {
                      const curVal = currentBonuses?.[row.key] ?? 0;
                      const candVal = candidateBonuses?.[row.key] ?? 0;
                      if (curVal === 0 && candVal === 0) return null;
                      const diff = candVal - curVal;
                      return (
                        <div
                          key={row.key}
                          className="rounded-lg border border-white/10 bg-[#0b0814] px-2 py-1.5"
                        >
                          <div className="text-[10px] text-slate-400">{row.label}</div>
                          <div className="font-mono-num font-bold text-slate-100">
                            {formatPct(candVal)}
                          </div>
                          {diff !== 0 && (
                            <div
                              className={`text-[10px] font-bold ${
                                diff > 0 ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {formatPct(diff)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Compatible Items List */}
              {compatibleItems.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-black/35 p-6 text-center text-xs text-slate-400">
                  Você ainda não possui itens compatíveis com este espaço no inventário.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {compatibleItems.map((item) => {
                    const rarity = RARITY_META[item.rarity];
                    const isEquippedHere = profile.equipped[selectedSlot] === item.instanceId;
                    const isSelected = candidateItem?.instanceId === item.instanceId;
                    return (
                      <button
                        key={item.instanceId}
                        type="button"
                        onClick={() => setCandidateId(item.instanceId)}
                        className={`rounded-xl border p-3 text-left flex items-center gap-3 cursor-pointer transition ${
                          isSelected
                            ? `bg-amber-500/15 border-amber-300`
                            : `bg-black/40 ${rarity.borderClass} hover:bg-white/5`
                        }`}
                      >
                        <div className="w-11 h-11 rounded-lg border border-white/10 bg-[#090710] shrink-0 overflow-hidden">
                          <ShopItemArtwork
                            id={item.templateId}
                            name={item.name}
                            rarity={item.rarity}
                            size="sm"
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-50 truncate">
                            {item.name}
                          </div>
                          <div className="text-[10px] flex items-center gap-1.5 mt-0.5">
                            <span className={rarity.textClass}>{rarity.label}</span>
                            <span className="text-slate-500">·</span>
                            <span className="text-slate-300 font-mono-num">Nv. {item.level}</span>
                            {isEquippedHere && (
                              <span className="ml-auto rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200 uppercase">
                                Equipado
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer Action Buttons */}
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-t border-white/10 bg-[#0b0814]">
              {currentEquippedForModal ? (
                <button
                  type="button"
                  onClick={() => handleUnequip(selectedSlot)}
                  className="min-h-[42px] px-4 rounded-xl border border-rose-400/50 bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-100 cursor-pointer"
                >
                  Desequipar
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedSlot(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Fechar
                </button>
                {candidateItem && profile.equipped[selectedSlot] !== candidateItem.instanceId && (
                  <button
                    type="button"
                    onClick={() => handleEquip(candidateItem)}
                    className="min-h-[42px] px-5 rounded-xl border border-amber-300/80 bg-gradient-to-b from-amber-400 to-amber-600 text-xs font-bold text-[#150f04] shadow-[0_6px_18px_rgba(245,158,11,0.35)] cursor-pointer active:scale-95 transition"
                  >
                    Equipar
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
