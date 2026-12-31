/** Crafting recipes. Each recipe lists exact ingredient counts and its output. */
export const RECIPES = [
  // --- materials -----------------------------------------------------------
  { id: 'planks', cat: 'Materials', out: { id: 'planks', count: 4 }, in: [{ id: 'log', count: 1 }] },
  { id: 'stick', cat: 'Materials', out: { id: 'stick', count: 4 }, in: [{ id: 'planks', count: 2 }] },
  { id: 'stone_bricks', cat: 'Materials', out: { id: 'stone_bricks', count: 4 }, in: [{ id: 'cobble', count: 4 }] },
  { id: 'sandstone', cat: 'Materials', out: { id: 'sandstone', count: 2 }, in: [{ id: 'sand', count: 2 }] },
  { id: 'iron_ingot', cat: 'Materials', out: { id: 'iron_ingot', count: 1 }, in: [{ id: 'iron_ore', count: 1 }, { id: 'coal', count: 1 }] },
  { id: 'gold_ingot', cat: 'Materials', out: { id: 'gold_ingot', count: 1 }, in: [{ id: 'gold_ore', count: 1 }, { id: 'coal', count: 1 }] },
  { id: 'glass', cat: 'Materials', out: { id: 'glass', count: 2 }, in: [{ id: 'sand', count: 2 }, { id: 'coal', count: 1 }] },
  { id: 'torch', cat: 'Materials', out: { id: 'torch', count: 4 }, in: [{ id: 'coal', count: 1 }, { id: 'stick', count: 1 }] },

  // --- tools ---------------------------------------------------------------
  { id: 'wood_pickaxe', cat: 'Tools', out: { id: 'wood_pickaxe', count: 1 }, in: [{ id: 'planks', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'stone_pickaxe', cat: 'Tools', out: { id: 'stone_pickaxe', count: 1 }, in: [{ id: 'cobble', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'iron_pickaxe', cat: 'Tools', out: { id: 'iron_pickaxe', count: 1 }, in: [{ id: 'iron_ingot', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'diamond_pickaxe', cat: 'Tools', out: { id: 'diamond_pickaxe', count: 1 }, in: [{ id: 'diamond', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'wood_axe', cat: 'Tools', out: { id: 'wood_axe', count: 1 }, in: [{ id: 'planks', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'stone_axe', cat: 'Tools', out: { id: 'stone_axe', count: 1 }, in: [{ id: 'cobble', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'iron_axe', cat: 'Tools', out: { id: 'iron_axe', count: 1 }, in: [{ id: 'iron_ingot', count: 3 }, { id: 'stick', count: 2 }] },
  { id: 'wood_shovel', cat: 'Tools', out: { id: 'wood_shovel', count: 1 }, in: [{ id: 'planks', count: 1 }, { id: 'stick', count: 2 }] },
  { id: 'stone_shovel', cat: 'Tools', out: { id: 'stone_shovel', count: 1 }, in: [{ id: 'cobble', count: 1 }, { id: 'stick', count: 2 }] },
  { id: 'iron_shovel', cat: 'Tools', out: { id: 'iron_shovel', count: 1 }, in: [{ id: 'iron_ingot', count: 1 }, { id: 'stick', count: 2 }] },

  // --- weapons -------------------------------------------------------------
  { id: 'wood_sword', cat: 'Weapons', out: { id: 'wood_sword', count: 1 }, in: [{ id: 'planks', count: 2 }, { id: 'stick', count: 1 }] },
  { id: 'stone_sword', cat: 'Weapons', out: { id: 'stone_sword', count: 1 }, in: [{ id: 'cobble', count: 2 }, { id: 'stick', count: 1 }] },
  { id: 'iron_sword', cat: 'Weapons', out: { id: 'iron_sword', count: 1 }, in: [{ id: 'iron_ingot', count: 2 }, { id: 'stick', count: 1 }] },
  { id: 'diamond_sword', cat: 'Weapons', out: { id: 'diamond_sword', count: 1 }, in: [{ id: 'diamond', count: 2 }, { id: 'stick', count: 1 }] },
];

export const RECIPE_CATS = ['Tools', 'Weapons', 'Materials'];
