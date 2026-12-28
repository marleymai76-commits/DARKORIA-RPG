import React, { useMemo, useState } from 'react';
import { REWARD_ART } from '../data/rewardArt';
import { Coins, Hammer, Package, Shield, Swords, X } from 'lucide-react';
import { BLACKSMITH_RECIPES, MARKET_CATALOG_MAP } from '../data/market';
import { normalizeEconomyState } from '../services/storage';
import { PlayerProfile } from '../types/game';
import { ShopItemArtwork } from './ShopItemArtwork';

interface BlacksmithTorinModalProps {
  open: boolean;
  profile: PlayerProfile;
  onClose: () => void;
  onCraftRecipe: (recipeId: string) => { ok: boolean; message: string };
}

const RARITY_COLOR: Record<string, string> = {
  comum: '#94a3b8',
  incomum: '#34d399',
  raro: '#38bdf8',
  epico: '#c084fc',
  lendario: '#fbbf24',
  mitico: '#fb7185',
  ancestral: '#f97316',
};

export const BlacksmithTorinModal: React.FC<BlacksmithTorinModalProps> = ({
  open,
  profile,
  onClose,
  onCraftRecipe,
}) => {
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const economy = useMemo(() => normalizeEconomyState(profile.economy), [profile.economy]);
  const bag = economy.bag;

  const visibleRecipes = useMemo(() => {
    const unlocked = new Set(economy.unlockedRecipes);
    return BLACKSMITH_RECIPES.filter((r) => !r.requiresUnlock || unlocked.has(r.id));
  }, [economy.unlockedRecipes]);

  if (!open) return null;

  const gatheringStock = [
    { id: 'mat_dark_ore', label: 'Minério Sombrio', color: '#f59e0b' },
    { id: 'mat_arcane_herb', label: 'Erva Arcana', color: '#34d399' },
    { id: 'mat_ancient_scale', label: 'Escama Antiga', color: '#38bdf8' },
  ];

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-2 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Oficina de Forja do Ferreiro Torin"
    >
      <div
        className="w-full max-w-[780px] max-h-[92dvh] flex flex-col rounded-xl border border-orange-500/45 bg-[#201D30] text-zinc-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-orange-500/25 bg-[#2C2739] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Hammer className="w-5 h-5 text-orange-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-orange-200 truncate">
                Ferreiro Torin · Oficina da Bastilha [0, 0]
              </h2>
              <p className="text-xs text-zinc-300 truncate">
                Use os materiais coletados no mundo aberto para forjar equipamentos reais.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[36px] min-h-[36px] rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
            aria-label="Fechar oficina de Torin"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Material & Coins Summary Bar */}
        <div className="px-4 py-2.5 border-b border-zinc-800 bg-[#232035] flex flex-wrap items-center gap-2.5 text-xs shrink-0">
          <span className="inline-flex items-center gap-1.5 font-mono font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
            <Coins className="w-3.5 h-3.5" />
            {profile.coins.toLocaleString('pt-BR')}
          </span>
          {gatheringStock.map((m) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-zinc-800 bg-zinc-900/80 text-[11px]"
            >
              <Package className="w-3.5 h-3.5" style={{ color: m.color }} />
              <span className="text-zinc-300">{m.label}:</span>
              <strong className="font-mono text-zinc-100">{bag[m.id] ?? 0}</strong>
            </span>
          ))}
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-3 px-3 py-2 rounded-lg text-xs font-semibold border ${
              feedback.ok
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {/* Recipe List */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {visibleRecipes.map((recipe) => {
            const hasCoins = profile.coins >= recipe.goldCost;
            const hasEssence = (profile.campaign.elementalEssence ?? 0) >= recipe.essenceCost;
            const hasFragments = (profile.campaign.ancestralFragments ?? 0) >= recipe.fragmentCost;
            const hasMaterials = recipe.materials.every((m) => (bag[m.itemId] ?? 0) >= m.qty);
            const canCraft = hasCoins && hasEssence && hasFragments && hasMaterials;
            const rarityHex = RARITY_COLOR[recipe.rarity] ?? '#e2e8f0';

            return (
              <div
                key={recipe.id}
                className="rounded-xl border border-zinc-700/70 bg-[#2E2A44] p-3 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-start gap-2.5">
                    <ShopItemArtwork
                      id={`torin_${recipe.id}`}
                      name={recipe.name}
                      category={recipe.category === 'weapon' ? 'weapons' : 'armor'}
                      rarity={recipe.rarity}
                      size="sm"
                      className="shrink-0 !h-[76px] !w-[76px]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {recipe.category === 'weapon' ? (
                            <Swords className="w-3.5 h-3.5 shrink-0" style={{ color: rarityHex }} />
                          ) : (
                            <Shield className="w-3.5 h-3.5 shrink-0" style={{ color: rarityHex }} />
                          )}
                          <h3
                            className="text-xs sm:text-[13px] font-bold leading-snug truncate"
                            style={{ color: rarityHex }}
                          >
                            {recipe.name}
                          </h3>
                        </div>
                        <span
                          className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border shrink-0"
                          style={{ color: rarityHex, borderColor: `${rarityHex}55` }}
                        >
                          {recipe.rarity}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 mt-1 leading-snug line-clamp-2">
                        {recipe.description}
                      </p>
                    </div>
                  </div>

                  {/* Cost tags */}
                  <div className="flex flex-wrap gap-1 mt-2 text-[10px]">
                    <span
                      className={`px-1.5 py-0.5 rounded border font-mono ${
                        hasCoins
                          ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1"><img src={REWARD_ART.ouro} alt="" className="w-3.5 h-3.5 rounded object-cover" />{recipe.goldCost}</span>
                    </span>
                    {recipe.materials.map((m) => {
                      const owned = bag[m.itemId] ?? 0;
                      const ok = owned >= m.qty;
                      const matDef = MARKET_CATALOG_MAP[m.itemId];
                      const label = matDef?.name ?? m.itemId;
                      return (
                        <span
                          key={m.itemId}
                          className={`inline-flex items-center gap-1.5 pr-2 pl-1 py-0.5 rounded border ${
                            ok
                              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                              : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                          }`}
                        >
                          <ShopItemArtwork
                            id={`torin_mat_${recipe.id}_${m.itemId}`}
                            name={label}
                            category={matDef?.category ?? 'materials'}
                            subLabel={matDef?.subLabel}
                            rarity={matDef?.rarity ?? 'comum'}
                            size="xs"
                            className="!w-5 !h-5 !rounded"
                          />
                          <span>
                            {owned}/{m.qty} {label}
                          </span>
                        </span>
                      );
                    })}
                    {recipe.essenceCost > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          hasEssence
                            ? 'border-purple-500/35 bg-purple-500/10 text-purple-200'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {recipe.essenceCost} Essência
                      </span>
                    )}
                    {recipe.fragmentCost > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded border ${
                          hasFragments
                            ? 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {recipe.fragmentCost} Frag.
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!canCraft}
                  onClick={() => {
                    const result = onCraftRecipe(recipe.id);
                    setFeedback(result);
                  }}
                  className={`w-full min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    canCraft
                      ? 'bg-orange-600 hover:bg-orange-500 text-white'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-400 cursor-not-allowed'
                  }`}
                >
                  <Hammer className="w-3.5 h-3.5" />
                  {canCraft ? 'Forjar Equipamento' : 'Materiais Insuficientes'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
