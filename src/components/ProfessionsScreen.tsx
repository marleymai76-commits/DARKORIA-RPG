import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CRAFTED_CONSUMABLE_XP,
  CRAFTED_EQUIPMENT,
  MARKET_ITEM_MAP,
  PROFESSIONS,
  PROFESSION_DAILY_LIMITS,
  RECIPES,
  normalizeProfessionState,
  professionLevel,
  xpForNextLevel,
  type ProfessionId,
} from '../data/professions';
import { advanceProfessionObjective } from '../data/strategyPhaseOne';
import { grantAccountXp } from '../services/storage';
import {
  playerMarketApi,
  type ProfessionServerResult,
  type PublicListing,
  type SaleNotice,
} from '../services/playerMarketApi';
import type { EquipmentItem, PlayerProfile } from '../types/game';
import { ITEM_ICONS } from '../data/itemIcons';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface Props {
  profile: PlayerProfile;
  onUpdateProfile: (next: PlayerProfile) => void;
  onBack: () => void;
  onGoToShop?: () => void;
}

type MarketFilter = 'all' | 'material' | 'crafted';

function expiresLabel(expiresAt: number): string {
  const ms = expiresAt - Date.now();
  if (ms <= 0) return 'expirando';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `expira em ${Math.floor(hours / 24)} dias`;
  if (hours >= 1) return `expira em ${hours}h`;
  return 'expira em menos de 1h';
}

/**
 * Profissões + Mercado entre jogadores.
 * Estoque, anúncios e limites diários são validados no servidor:
 * anunciar tira o item do estoque (custódia), comprar transfere item e
 * ouro entre as contas, e o vendedor recebe mesmo offline.
 */
export const ProfessionsScreen: React.FC<Props> = ({ profile, onUpdateProfile, onBack, onGoToShop }) => {
  const [msg, setMsg] = useState('Conectando ao servidor do mercado…');
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [listings, setListings] = useState<PublicListing[]>([]);
  const [myListings, setMyListings] = useState<PublicListing[]>([]);
  const [saleNotices, setSaleNotices] = useState<SaleNotice[]>([]);
  const [filter, setFilter] = useState<MarketFilter>('all');
  const [confirmBuyId, setConfirmBuyId] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, { qty: string; price: string }>>({});
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const state = normalizeProfessionState(profile.professions);
  const limits = PROFESSION_DAILY_LIMITS;

  /** Espelha no perfil o estado autoritativo que o servidor devolveu. */
  const applyServerResult = useCallback(
    (res: ProfessionServerResult, advanceObjective: boolean) => {
      if (!res.professions && !res.serverBalances) return;
      const current = profileRef.current;
      const next: PlayerProfile = {
        ...current,
        coins: res.serverBalances ? res.serverBalances.coins : current.coins,
        professions: res.professions
          ? normalizeProfessionState(res.professions)
          : current.professions,
      };
      onUpdateProfile(advanceObjective ? advanceProfessionObjective(next) : next);
      if (res.saleNotices) setSaleNotices(res.saleNotices);
    },
    [onUpdateProfile]
  );

  const refreshListings = useCallback(async () => {
    const res = await playerMarketApi.listings(profileRef.current.playerId);
    if (res.ok) {
      setListings(res.listings);
      setMyListings(res.myListings);
    }
    return res;
  }, []);

  const connect = useCallback(async () => {
    setBusy('connect');
    const current = profileRef.current;
    const res = await playerMarketApi.state(
      current.playerId,
      current.playerName,
      normalizeProfessionState(current.professions)
    );
    setBusy(null);
    if (!res.ok) {
      setLoaded(false);
      setMsg(res.message ?? 'Não deu para conectar ao mercado. Tenta de novo.');
      return;
    }
    applyServerResult(res, false);
    setLoaded(true);
    const notices = res.saleNotices ?? [];
    setMsg(
      notices.length > 0
        ? 'Você vendeu no mercado enquanto estava fora! O ouro já entrou na sua conta.'
        : 'Colete, fabrique e venda direto — ou anuncie para outros jogadores comprarem.'
    );
    await refreshListings();
  }, [applyServerResult, refreshListings]);

  useEffect(() => {
    void connect();
    // Só na abertura da tela; o perfil mais novo vem de profileRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runAction = async (
    actionId: string,
    fn: () => Promise<ProfessionServerResult>,
    successMsg: (res: ProfessionServerResult) => string,
    advanceObjective = true
  ) => {
    if (busy) return undefined;
    setBusy(actionId);
    const res = await fn();
    setBusy(null);
    // Mesmo em erro de regra o servidor devolve o estado atual: espelha.
    applyServerResult(res, res.ok && advanceObjective);
    if (!res.ok) {
      setMsg(res.message ?? 'Não deu para fazer isso agora.');
      if (res.offline) setLoaded(false);
      return res;
    }
    setMsg(successMsg(res));
    return res;
  };

  const onGather = (id: ProfessionId) =>
    runAction(
      `gather_${id}`,
      () => playerMarketApi.gather(profile.playerId, id),
      (res) => `+${res.gained} ${res.materialName}! Continue coletando ou fabrique algo.`
    );

  const onCraft = (recipeId: string) =>
    runAction(
      `craft_${recipeId}`,
      () => playerMarketApi.craft(profile.playerId, recipeId),
      () => {
        const recipe = RECIPES.find((r) => r.id === recipeId);
        return `${recipe?.emoji ?? ''} ${recipe?.name ?? 'Item'} fabricado! Venda direto ou anuncie para jogadores.`;
      }
    );

  const onSellDirect = (recipeId: string) =>
    runAction(
      `sell_${recipeId}`,
      () => playerMarketApi.sellDirect(profile.playerId, recipeId),
      (res) => `Vendido direto por ${res.gold} de ouro!`
    );

  const onUse = async (recipeId: string) => {
    const recipe = RECIPES.find((r) => r.id === recipeId);
    if (!recipe || busy) return;
    setBusy(`use_${recipeId}`);
    const res = await playerMarketApi.useCrafted(profile.playerId, recipeId);
    setBusy(null);
    if (!res.ok) {
      applyServerResult(res, false);
      setMsg(res.message ?? 'Não deu para usar.');
      if (res.offline) setLoaded(false);
      return;
    }
    // Servidor já consumiu o item; agora aplica o efeito no perfil.
    const current = profileRef.current;
    const equipment = CRAFTED_EQUIPMENT[recipeId];
    let extra: Partial<PlayerProfile> = {};
    let text: string;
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
      extra = { inventory: [...current.inventory, item] };
      text = `${recipe.name} foi para a sua mochila! Equipe no Inventário/Equipamento do lobby.`;
    } else {
      const xp = CRAFTED_CONSUMABLE_XP[recipeId] ?? 0;
      const xpRes = grantAccountXp(current, xp);
      extra = { accountLevel: xpRes.accountLevel, accountXp: xpRes.accountXp };
      text = `${recipe.name} usado: +${xp} XP da conta${xpRes.leveledUp ? ` — subiu para o nível ${xpRes.accountLevel}!` : ''}`;
    }
    onUpdateProfile(
      advanceProfessionObjective({
        ...current,
        ...extra,
        coins: res.serverBalances ? res.serverBalances.coins : current.coins,
        professions: res.professions
          ? normalizeProfessionState(res.professions)
          : current.professions,
      })
    );
    setMsg(text);
  };

  const formFor = (itemId: string) =>
    forms[itemId] ?? {
      qty: '1',
      price: String(MARKET_ITEM_MAP[itemId]?.referencePriceCoins ?? 20),
    };

  const setForm = (itemId: string, patch: Partial<{ qty: string; price: string }>) =>
    setForms((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] ?? {
          qty: '1',
          price: String(MARKET_ITEM_MAP[itemId]?.referencePriceCoins ?? 20),
        }),
        ...patch,
      },
    }));

  const onAnnounce = async (itemId: string) => {
    const def = MARKET_ITEM_MAP[itemId];
    const form = formFor(itemId);
    const qty = Math.floor(Number(form.qty));
    const price = Math.floor(Number(form.price));
    if (!def || !Number.isInteger(qty) || qty < 1 || !Number.isInteger(price) || price < 1) {
      setMsg('Preencha quantidade e preço por unidade com números inteiros.');
      return;
    }
    const res = await runAction(
      `announce_${itemId}`,
      () => playerMarketApi.createListing(profile.playerId, itemId, qty, price),
      () =>
        `Anúncio no ar: ${qty}x ${def.name} por ${price} de ouro cada. O item fica guardado no anúncio até vender, cancelar ou expirar (7 dias).`
    );
    if (res?.ok) await refreshListings();
  };

  const onBuy = async (listing: PublicListing) => {
    if (confirmBuyId !== listing.id) {
      setConfirmBuyId(listing.id);
      setMsg(
        `Confirmar compra: ${listing.quantity}x ${listing.itemName} por ${listing.totalPriceCoins} de ouro? Toque em Confirmar.`
      );
      return;
    }
    setConfirmBuyId(null);
    const res = await runAction(
      `buy_${listing.id}`,
      () => playerMarketApi.buyListing(profile.playerId, listing.id),
      () =>
        `Compra feita: ${listing.quantity}x ${listing.itemName} entrou no seu estoque de profissões por ${listing.totalPriceCoins} de ouro.`
    );
    await refreshListings();
    if (!res?.ok) setConfirmBuyId(null);
  };

  const onCancel = async (listing: PublicListing) => {
    const res = await runAction(
      `cancel_${listing.id}`,
      () => playerMarketApi.cancelListing(profile.playerId, listing.id),
      () => `Anúncio cancelado: ${listing.quantity}x ${listing.itemName} voltou para o seu estoque.`,
      false
    );
    if (res?.ok) await refreshListings();
  };

  const onAckNotices = async () => {
    const ids = saleNotices.map((n) => n.id);
    setSaleNotices([]);
    await playerMarketApi.ackSaleNotices(profile.playerId, ids);
  };

  const announceForm = (itemId: string, have: number) => {
    const def = MARKET_ITEM_MAP[itemId];
    if (!def) return null;
    const form = formFor(itemId);
    return (
      <span className="flex flex-wrap items-center gap-2">
        <label className="text-[11px] text-zinc-400">
          Qtd{' '}
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={def.maxQuantityPerListing}
            value={form.qty}
            onChange={(e) => setForm(itemId, { qty: e.target.value })}
            className="w-16 rounded-md border border-zinc-700 bg-black/50 px-2 py-1.5 text-xs text-zinc-100"
            aria-label={`Quantidade de ${def.name} para anunciar`}
          />
        </label>
        <label className="text-[11px] text-zinc-400">
          Ouro/un{' '}
          <input
            type="number"
            inputMode="numeric"
            min={def.minUnitPriceCoins}
            max={def.maxUnitPriceCoins}
            value={form.price}
            onChange={(e) => setForm(itemId, { price: e.target.value })}
            className="w-20 rounded-md border border-zinc-700 bg-black/50 px-2 py-1.5 text-xs text-zinc-100"
            aria-label={`Preço por unidade de ${def.name}`}
          />
        </label>
        <button
          type="button"
          disabled={!loaded || busy !== null || have <= 0}
          onClick={() => void onAnnounce(itemId)}
          className="px-3 py-2 rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-200 text-xs font-bold disabled:opacity-40"
        >
          Anunciar p/ jogadores
        </button>
        <span className="text-[11px] text-zinc-400">
          preço de {def.minUnitPriceCoins} a {def.maxUnitPriceCoins}/un
        </span>
      </span>
    );
  };

  const listingCard = (listing: PublicListing) => (
    <div
      key={listing.id}
      className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-800 bg-black/30 p-3"
    >
      <img
        src={ITEM_ICONS[listing.itemId]}
        alt={listing.itemName}
        className="h-[64px] w-[64px] shrink-0 rounded-xl border border-fuchsia-500/40 object-cover"
        loading="lazy"
      />
      <span className="text-sm font-bold flex-1 min-w-[160px]">
        {listing.quantity}x {listing.itemName}
        <span className="block text-xs font-normal text-zinc-400">
          {listing.unitPriceCoins} ouro/un · total {listing.totalPriceCoins} ouro · vendedor:{' '}
          {listing.isMine ? 'você' : listing.sellerName} · {expiresLabel(listing.expiresAt)}
        </span>
      </span>
      {listing.isMine ? (
        <button
          type="button"
          disabled={!loaded || busy !== null}
          onClick={() => void onCancel(listing)}
          className="px-3 py-2 rounded-lg border border-rose-400/60 bg-rose-500/15 text-rose-200 text-xs font-bold disabled:opacity-40"
        >
          Cancelar anúncio
        </button>
      ) : (
        <button
          type="button"
          disabled={!loaded || busy !== null}
          onClick={() => void onBuy(listing)}
          className={`px-3 py-2 rounded-lg border text-xs font-bold disabled:opacity-40 ${
            confirmBuyId === listing.id
              ? 'border-emerald-300 bg-emerald-500/30 text-emerald-100'
              : 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
          }`}
        >
          {confirmBuyId === listing.id
            ? `Confirmar (${listing.totalPriceCoins} ouro)`
            : `Comprar (${listing.totalPriceCoins} ouro)`}
        </button>
      )}
    </div>
  );

  const visibleListings = listings.filter(
    (l) => filter === 'all' || l.kind === filter
  );

  return (
    <div className="min-h-full bg-[#0d0816] text-zinc-100 p-4 pb-24 overflow-y-auto">
      <div className="max-w-3xl mx-auto flex flex-col gap-4">
        <PaintedMenuBanner image="/assets/images/lobby_theron.webp" title="Profissões e Mercado" subtitle="Ferreiro, Alquimista e Caçador — coletar, fabricar e vender" accentColor="#FACC15" />
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-lg font-extrabold text-amber-200">Profissões e Mercado</h1>
          <button type="button" onClick={onBack}
            className="px-4 py-2 rounded-lg border border-zinc-700 bg-black/40 text-sm font-bold">Voltar</button>
        </div>
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-xs text-zinc-300 min-w-0">
            <strong className="text-fuchsia-200">Mercado entre jogadores</strong> = você anuncia
            e outro jogador compra, só em ouro. Itens do jogo com preço fixo (equipamentos,
            baús, heróis, forja) ficam na <strong className="text-amber-200">Loja</strong>.
          </p>
          {onGoToShop && (
            <button
              type="button"
              onClick={onGoToShop}
              className="min-h-[38px] px-3.5 rounded-lg bg-amber-500/20 border border-amber-400/60 hover:bg-amber-500/30 text-amber-100 text-xs font-extrabold whitespace-nowrap"
            >
              🛍️ Ir para a Loja →
            </button>
          )}
        </section>
        <p className="text-sm text-purple-200">{msg}</p>
        {!loaded && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void connect()}
            className="self-start px-4 py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/70 text-amber-200 text-sm font-bold disabled:opacity-40"
          >
            {busy === 'connect' ? 'Conectando…' : 'Tentar conectar de novo'}
          </button>
        )}
        <p className="text-xs text-zinc-400">
          Ouro: {profile.coins} · Vendas: {state.soldCount} · Ouro ganho vendendo: {state.goldEarned}
        </p>
        <section className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-sky-100">
          <strong>Limites de hoje</strong> (reseta à meia-noite, horário de Brasília): coletas{' '}
          {state.daily.gathers}/{limits.gathers} · fabricações {state.daily.crafts}/{limits.crafts}{' '}
          · venda direta {state.daily.directSellGold}/{limits.directSellGold} de ouro · anúncios
          criados {state.daily.listingsCreated}/{limits.listingsCreated} (máx.{' '}
          {limits.activeListings} ativos). Vender para outro jogador não tem teto de ouro: o ouro
          só muda de dono.
        </section>

        {saleNotices.length > 0 && (
          <section className="rounded-xl border border-emerald-400/50 bg-emerald-500/10 p-3 flex flex-col gap-2">
            <h2 className="text-sm font-bold text-emerald-200">Você vendeu no mercado!</h2>
            {saleNotices.map((notice) => (
              <p key={notice.id} className="text-xs text-emerald-100">
                {notice.quantity}x {notice.itemName} para {notice.buyerName} por{' '}
                {notice.totalPriceCoins} de ouro — já entrou na sua conta.
              </p>
            ))}
            <button
              type="button"
              onClick={() => void onAckNotices()}
              className="self-start px-3 py-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 text-xs font-bold"
            >
              Entendi
            </button>
          </section>
        )}

        {PROFESSIONS.map((prof) => {
          const xp = state.xp[prof.id];
          const level = professionLevel(xp);
          const next = xpForNextLevel(level);
          const recipes = RECIPES.filter((r) => r.profession === prof.id);
          const materialHave = state.materials[prof.materialId] ?? 0;
          return (
            <section key={prof.id} className="rounded-xl border border-amber-500/30 bg-[#120b1f] p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-amber-200">{prof.emoji} {prof.name} · Nível {level}</h2>
                <span className="flex items-center gap-2 text-xs text-zinc-400">
                  <img src={ITEM_ICONS[prof.materialId]} alt={prof.materialName}
                    className="h-10 w-10 rounded-lg border border-amber-500/40 object-cover" loading="lazy" />
                  {prof.materialName}: {materialHave} · XP {xp}{Number.isFinite(next) ? `/${next}` : ' (máx)'}
                </span>
              </div>
              <p className="text-xs text-zinc-300">{prof.description}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" disabled={!loaded || busy !== null} onClick={() => void onGather(prof.id)}
                  className="px-4 py-2.5 rounded-lg bg-amber-500/20 border border-amber-400/70 text-amber-200 text-sm font-bold disabled:opacity-40">
                  {prof.gatherLabel} (+material, +XP)
                </button>
                {announceForm(prof.materialId, materialHave)}
              </div>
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
                          Custa {recipe.materialQty} material (tem {mats}) · nível {recipe.minLevel} · venda direta {recipe.sellPriceCoins} ouro · no estoque: {have}
                        </span>
                      </span>
                      <button type="button" disabled={!loaded || busy !== null} onClick={() => void onCraft(recipe.id)}
                        className="px-3 py-2 rounded-lg border border-emerald-400/60 bg-emerald-500/15 text-emerald-200 text-xs font-bold disabled:opacity-40">
                        Fabricar
                      </button>
                      <button type="button" disabled={!loaded || busy !== null || have <= 0} onClick={() => void onSellDirect(recipe.id)}
                        className="px-3 py-2 rounded-lg border border-amber-400/60 bg-amber-500/15 text-amber-200 text-xs font-bold disabled:opacity-40">
                        Vender direto
                      </button>
                      <button type="button" disabled={!loaded || busy !== null || have <= 0} onClick={() => void onUse(recipe.id)}
                        className="px-3 py-2 rounded-lg border border-sky-400/60 bg-sky-500/15 text-sky-200 text-xs font-bold disabled:opacity-40">
                        {CRAFTED_EQUIPMENT[recipe.id] ? 'Enviar para mochila' : `Usar (+${CRAFTED_CONSUMABLE_XP[recipe.id] ?? 0} XP)`}
                      </button>
                      <span className="w-full">{announceForm(recipe.id, have)}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        <section className="rounded-xl border border-fuchsia-500/30 bg-[#140b20] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-fuchsia-200">🏪 Mercado entre jogadores</h2>
            <button
              type="button"
              disabled={!loaded || busy !== null}
              onClick={() => void refreshListings().then(() => setMsg('Anúncios atualizados.'))}
              className="px-3 py-2 rounded-lg border border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-200 text-xs font-bold disabled:opacity-40"
            >
              Atualizar anúncios
            </button>
          </div>
          <p className="text-xs text-zinc-300">
            Anuncie material ou item fabricado com o seu preço em ouro. Outro jogador compra, o
            item vai para o estoque dele e o ouro entra na sua conta — mesmo se você estiver
            offline. Anúncio dura 7 dias; se expirar ou você cancelar, o item volta para você.
          </p>

          <h3 className="text-sm font-bold text-zinc-200">
            Meus anúncios ({myListings.length}/{limits.activeListings})
          </h3>
          {myListings.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Nenhum anúncio seu no ar. Use “Anunciar p/ jogadores” num material ou item acima.
            </p>
          ) : (
            <div className="flex flex-col gap-2">{myListings.map(listingCard)}</div>
          )}

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'Todos'],
                ['material', 'Materiais'],
                ['crafted', 'Fabricados'],
              ] as Array<[MarketFilter, string]>
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setFilter(value)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${
                  filter === value
                    ? 'border-fuchsia-300 bg-fuchsia-500/30 text-fuchsia-100'
                    : 'border-zinc-700 bg-black/40 text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {visibleListings.length === 0 ? (
            <p className="text-xs text-zinc-400">
              Nenhum anúncio de jogadores agora. Seja o primeiro a anunciar!
            </p>
          ) : (
            <div className="flex flex-col gap-2">{visibleListings.map(listingCard)}</div>
          )}
        </section>

        <p className="text-xs text-zinc-400">
          Tudo por ouro do jogo, sem dinheiro real. Estoque, anúncios e limites são conferidos no
          servidor para ninguém duplicar item ou ouro.
        </p>
      </div>
    </div>
  );
};
