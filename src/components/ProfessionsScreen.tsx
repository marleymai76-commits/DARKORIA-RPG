import React, { useState } from 'react';
import {
  CRAFTED_CONSUMABLE_XP,
  CRAFTED_EQUIPMENT,
  PROFESSIONS,
  RECIPES,
  consumeCrafted,
  craftRecipe,
  gatherMaterial,
  normalizeProfessionState,
  professionLevel,
  sellCrafted,
  xpForNextLevel,
  type ProfessionId,
} from '../data/professions';
import { advanceProfessionObjective } from '../data/strategyPhaseOne';
import { grantAccountXp } from '../services/storage';
import type { EquipmentItem, PlayerProfile } from '../types/game';
import { ITEM_ICONS } from '../data/itemIcons';

interface Props {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onBack: () => void;
}

/** Profissões + Mercado: coletar, fabricar e vender por ouro do jogo. */
export const ProfessionsScreen: React.FC<Props> = ({ profile, onUpdateProfile, onBack }) => {
  const [msg, setMsg] = useState('Colete material, fabrique e venda no mercado. Entra no seu objetivo do dia.');
  const state = normalizeProfessionState(profile.professions);

  const save = (
    nextState: typeof state,
    goldDelta = 0,
    extra: Partial<PlayerProfile> = {}
  ) => {
    // Toda ação de profissão avança o contrato de oficina do Objetivo
    // do dia (pontos, XP do Passe e skins), como a tela promete.
    onUpdateProfile(
      advanceProfessionObjective({
        ...profile,
        ...extra,
        coins: profile.coins + goldDelta,
        professions: nextState,
      })
    );
  };

  const onUse = (recipeId: string) => {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    const consumed = consumeCrafted(state, recipeId);
    if (!recipe || !consumed.ok) {
      setMsg(consumed.reason ?? 'Não deu para usar.');
      return;
    }
    const equipment = CRAFTED_EQUIPMENT[recipeId];
    if (equipment) {
      const level = professionLevel(state.xp[recipe.profession]);
      const scale = 1 + (level - 1) * 0.15;
      const bonuses = Object.fromEntries(
        Object.entries(equipment.bonuses).map(([k, v]) => [
          k,
          Math.round(v * scale * 10) / 10,
        ])
      );
      const item: EquipmentItem = {
        instanceId: `prof_${recipeId}_${Date.now()}`,
        templateId: `profissao_${recipeId}`,
        name: recipe.name,
        slot: equipment.slot,
        rarity: equipment.rarity,
        level: Math.max(1, level * 2),
        description: equipment.description,
        bonuses,
      };
      save(consumed.state, 0, { inventory: [...profile.inventory, item] });
      setMsg(`${recipe.name} foi para a sua mochila! Equipe no Inventário/Equipamento do lobby.`);
      return;
    }
    const xp = CRAFTED_CONSUMABLE_XP[recipeId] ?? 0;
    const xpRes = grantAccountXp(profile, xp);
    save(consumed.state, 0, {
      accountLevel: xpRes.accountLevel,
      accountXp: xpRes.accountXp,
    });
    setMsg(
      `${recipe.name} usado: +${xp} XP da conta${xpRes.leveledUp ? ` — subiu para o nível ${xpRes.accountLevel}!` : ''}`
    );
  };

  const onGather = (id: ProfessionId) => {
    const res = gatherMaterial(state, id);
    save(res.state);
    setMsg(`+${res.gained} ${res.materialName}! Continue coletando ou fabrique algo.`);
  };

  const onCraft = (recipeId: string) => {
    const res = craftRecipe(state, recipeId);
    if (!res.ok) { setMsg(res.reason ?? 'Não deu para fabricar.'); return; }
    save(res.state);
    const recipe = RECIPES.find((r) => r.id === recipeId);
    setMsg(`${recipe?.emoji ?? ''} ${recipe?.name ?? 'Item'} fabricado! Venda no mercado abaixo.`);
  };

  const onSell = (recipeId: string) => {
    const res = sellCrafted(state, recipeId);
    if (!res.ok) { setMsg(res.reason ?? 'Não deu para vender.'); return; }
    save(res.state, res.gold);
    setMsg(`Vendido por ${res.gold} de ouro! Saldo: ${profile.coins + res.gold}.`);
  };

  return (
    <div className="min-h-full bg-[#0d0816] text-zinc-100 p-4 pb-24 overflow-y-auto">
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-lg font-extrabold text-amber-200">⚒️ Profissões e Mercado</h1>
          <button type="button" onClick={onBack}
            className="px-4 py-2 rounded-lg border border-zinc-700 bg-black/40 text-sm font-bold">Voltar</button>
        </div>
        <p className="text-sm text-purple-200">{msg}</p>
        <p className="text-xs text-zinc-400">
          Ouro: {profile.coins} · Vendas no mercado: {state.soldCount} · Ouro ganho vendendo: {state.goldEarned}
        </p>

        {PROFESSIONS.map((prof) => {
          const xp = state.xp[prof.id];
          const level = professionLevel(xp);
          const next = xpForNextLevel(level);
          const recipes = RECIPES.filter((r) => r.profession === prof.id);
          return (
            <section key={prof.id} className="rounded-xl border border-amber-500/30 bg-[#120b1f] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-amber-200">{prof.emoji} {prof.name} · Nível {level}</h2>
                <span className="flex items-center gap-2 text-xs text-zinc-400">
                  <img src={ITEM_ICONS[prof.materialId]} alt={prof.materialName}
                    className="h-10 w-10 rounded-lg border border-amber-500/40 object-cover" loading="lazy" />
                  {prof.materialName}: {state.materials[prof.materialId] ?? 0} · XP {xp}{Number.isFinite(next) ? `/${next}` : ' (máx)'}
                </span>
              </div>
              <p className="text-xs text-zinc-300">{prof.description}</p>
              <button type="button" onClick={() => onGather(prof.id)}
                className="self-start px-4 py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/70 text-amber-200 text-sm font-bold">
                {prof.gatherLabel} (+material, +XP)
              </button>
              <div className="flex flex-col gap-2">
                {recipes.map((recipe) => {
                  const have = state.crafted[recipe.id] ?? 0;
                  const mats = state.materials[recipe.materialId] ?? 0;
                  return (
                    <div key={recipe.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-800 bg-black/30 p-3">
                      <img src={ITEM_ICONS[recipe.id]} alt={recipe.name}
                        className="h-[72px] w-[72px] shrink-0 rounded-xl border border-amber-500/40 object-cover shadow-[0_0_18px_rgba(245,158,11,0.15)]" loading="lazy" />
                      <span className="text-sm font-bold flex-1 min-w-[160px]">
                        {recipe.name}
                        <span className="block text-xs font-normal text-zinc-400">
                          Custa {recipe.materialQty} material (tem {mats}) · nível {recipe.minLevel} · vende por {recipe.sellPriceCoins} ouro · na mochila: {have}
                        </span>
                      </span>
                      <button type="button" onClick={() => onCraft(recipe.id)}
                        className="px-3 py-2 rounded-lg border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 text-xs font-bold">
                        Fabricar
                      </button>
                      <button type="button" onClick={() => onSell(recipe.id)} disabled={have <= 0}
                        className="px-3 py-2 rounded-lg border border-amber-400/60 bg-amber-500/15 text-amber-200 text-xs font-bold disabled:opacity-40">
                        Vender no mercado
                      </button>
                      <button type="button" onClick={() => onUse(recipe.id)} disabled={have <= 0}
                        className="px-3 py-2 rounded-lg border border-sky-400/60 bg-sky-500/15 text-sky-200 text-xs font-bold disabled:opacity-40">
                        {CRAFTED_EQUIPMENT[recipe.id] ? 'Enviar para mochila' : `Usar (+${CRAFTED_CONSUMABLE_XP[recipe.id] ?? 0} XP)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        <p className="text-xs text-zinc-500">
          Mercado entre jogadores com anúncios de verdade entra numa fase seguinte;
          por enquanto a venda é direta por ouro do jogo, sem dinheiro real.
        </p>
      </div>
    </div>
  );
};
