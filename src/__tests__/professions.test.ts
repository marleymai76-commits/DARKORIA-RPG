import { describe, expect, it } from 'vitest';
import {
  CRAFTED_CONSUMABLE_XP,
  CRAFTED_EQUIPMENT,
  consumeCrafted,
  craftRecipe,
  createDefaultProfessionState,
  gatherMaterial,
  normalizeProfessionState,
  professionLevel,
  sellCrafted,
  MARKET_ITEMS,
  PROFESSION_DAILY_LIMITS,
  PROFESSIONS,
  RECIPES,
  type ProfessionState,
} from '../data/professions';
import { ITEM_ICONS } from '../data/itemIcons';

describe('profissões e mercado', () => {
  it('coletar dá material e XP', () => {
    const res = gatherMaterial(createDefaultProfessionState(), 'ferreiro', () => 0);
    expect(res.gained).toBe(2);
    expect(res.state.materials['minerio_sombrio']).toBe(2);
    expect(res.state.xp.ferreiro).toBe(8);
  });

  it('fabricar consome material e vender paga ouro', () => {
    let state = createDefaultProfessionState();
    state = { ...state, materials: { minerio_sombrio: 3 } };
    const crafted = craftRecipe(state, 'lamina_forjada');
    expect(crafted.ok).toBe(true);
    expect(crafted.state.materials['minerio_sombrio']).toBe(0);
    expect(crafted.state.crafted.lamina_forjada).toBe(1);
    const sold = sellCrafted(crafted.state, 'lamina_forjada');
    expect(sold.ok).toBe(true);
    expect(sold.gold).toBe(90);
    expect(sold.state.soldCount).toBe(1);
  });

  it('não fabrica sem material nem sem nível', () => {
    const state = createDefaultProfessionState();
    expect(craftRecipe(state, 'lamina_forjada').ok).toBe(false);
    const rich = { ...state, materials: { minerio_sombrio: 99 } };
    expect(craftRecipe(rich, 'armadura_forjada').ok).toBe(false);
  });

  it('nível sobe com XP e normalize limpa lixo', () => {
    expect(professionLevel(0)).toBe(1);
    expect(professionLevel(50)).toBe(2);
    const n = normalizeProfessionState({ xp: { ferreiro: -5 }, materials: { x: 'abc', y: 3 } });
    expect(n.xp.ferreiro).toBe(0);
    expect(n.materials).toEqual({ y: 3 });
  });

  it('todo item fabricado tem uso real: equipamento ou consumível', () => {
    for (const recipe of RECIPES) {
      const usable =
        Boolean(CRAFTED_EQUIPMENT[recipe.id]) ||
        (CRAFTED_CONSUMABLE_XP[recipe.id] ?? 0) > 0;
      expect(usable, recipe.id).toBe(true);
    }
    const state = { ...createDefaultProfessionState(), crafted: { pocao_vida: 1 } };
    const used = consumeCrafted(state, 'pocao_vida');
    expect(used.ok).toBe(true);
    expect(used.state.crafted.pocao_vida).toBe(0);
    expect(consumeCrafted(used.state, 'pocao_vida').ok).toBe(false);
  });

  it('limites diários param coletar, fabricar e vender direto', () => {
    const date = '2026-12-27';
    let state = createDefaultProfessionState();
    for (let i = 0; i < PROFESSION_DAILY_LIMITS.gathers; i += 1) {
      const res = gatherMaterial(state, 'ferreiro', () => 0, date);
      expect(res.ok).toBe(true);
      state = res.state;
    }
    expect(gatherMaterial(state, 'ferreiro', () => 0, date).ok).toBe(false);
    expect(gatherMaterial(state, 'ferreiro', () => 0, '2026-12-28').ok).toBe(true);

    let rich: ProfessionState = {
      ...createDefaultProfessionState(),
      materials: { erva_lunar: 999 },
      crafted: { pocao_vida: 999 },
    };
    for (let i = 0; i < PROFESSION_DAILY_LIMITS.crafts; i += 1) {
      const res = craftRecipe(rich, 'pocao_vida', date);
      expect(res.ok).toBe(true);
      rich = res.state;
    }
    expect(craftRecipe(rich, 'pocao_vida', date).ok).toBe(false);

    let gold = 0;
    for (;;) {
      const res = sellCrafted(rich, 'pocao_vida', date);
      if (!res.ok) break;
      rich = res.state;
      gold += res.gold;
    }
    expect(gold).toBeLessThanOrEqual(PROFESSION_DAILY_LIMITS.directSellGold);
    expect(rich.daily.directSellGold).toBe(gold);
  });

  it('catálogo do mercado entre jogadores cobre materiais e fabricados com preço são', () => {
    // +1: cinza vulcânica da Ilha dos Cinco Ninhos Vazios (material negociável).
    expect(MARKET_ITEMS).toHaveLength(PROFESSIONS.length + RECIPES.length + 1 + 5); // +5 essências de dragão
    for (const item of MARKET_ITEMS) {
      expect(item.minUnitPriceCoins).toBeGreaterThan(0);
      expect(item.minUnitPriceCoins).toBeLessThanOrEqual(item.referencePriceCoins);
      expect(item.maxUnitPriceCoins).toBeGreaterThan(item.referencePriceCoins);
      expect(ITEM_ICONS[item.id], item.id).toMatch(/^data:image\/webp;base64,/);
    }
  });

  it('todo item e material do mercado tem imagem', () => {
    for (const recipe of RECIPES) {
      expect(ITEM_ICONS[recipe.id], recipe.id).toMatch(/^data:image\/webp;base64,/);
    }
    for (const prof of PROFESSIONS) {
      expect(ITEM_ICONS[prof.materialId], prof.materialId).toMatch(/^data:image\/webp;base64,/);
    }
  });
});
