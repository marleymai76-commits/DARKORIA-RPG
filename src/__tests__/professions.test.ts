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
  PROFESSIONS,
  RECIPES,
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

  it('todo item e material do mercado tem imagem', () => {
    for (const recipe of RECIPES) {
      expect(ITEM_ICONS[recipe.id], recipe.id).toMatch(/^data:image\/webp;base64,/);
    }
    for (const prof of PROFESSIONS) {
      expect(ITEM_ICONS[prof.materialId], prof.materialId).toMatch(/^data:image\/webp;base64,/);
    }
  });
});
