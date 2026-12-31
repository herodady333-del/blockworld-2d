/**
 * Block registry. `id` values are stored directly in chunk arrays (Uint8), so keep them < 256.
 * Every solid block is a full 16x16 tile; decorative blocks (grass tufts, flowers, torches) are sprites.
 */

export const B = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLE: 4,
  SAND: 5,
  SANDSTONE: 6,
  LOG: 7,
  LEAVES: 8,
  PLANKS: 9,
  COAL_ORE: 10,
  IRON_ORE: 11,
  GOLD_ORE: 12,
  DIAMOND_ORE: 13,
  GRAVEL: 14,
  WATER: 15,
  LAVA: 16,
  BEDROCK: 17,
  GLASS: 18,
  TORCH: 19,
  SNOW: 20,
  CACTUS: 21,
  TALLGRASS: 22,
  FLOWER_RED: 23,
  FLOWER_YELLOW: 24,
  MUSHROOM: 25,
  STONE_BRICKS: 26,
};

/** Tool tiers: 0 hand, 1 wood, 2 stone, 3 iron, 4 diamond. */
export const TIER_NAMES = ['hand', 'wooden', 'stone', 'iron', 'diamond'];

const def = (id, key, props) => ({
  id,
  key,
  name: props.name,
  solid: props.solid !== false,
  opaque: props.opaque !== false,
  hardness: props.hardness ?? 1,
  tool: props.tool ?? 'none',
  tier: props.tier ?? 0,
  light: props.light ?? 0,
  liquid: !!props.liquid,
  replaceable: !!props.replaceable,
  deco: !!props.deco,
  climb: !!props.climb,
  color: props.color,
  material: props.material ?? 'stone',
  drops: props.drops ?? null,
  item: 'item' in props ? props.item : key,
  stack: props.stack ?? 99,
  unbreakable: !!props.unbreakable,
  damage: props.damage ?? 0,
});

export const BLOCKS = [];
const add = (d) => {
  BLOCKS[d.id] = d;
  return d;
};

add(def(B.AIR, 'air', { name: 'Air', solid: false, opaque: false, hardness: 0, color: '#000', item: null }));

add(def(B.GRASS, 'grass', {
  name: 'Grass Block', hardness: 0.55, tool: 'shovel', color: '#5da33d', material: 'grass',
  drops: [{ id: 'dirt', min: 1, max: 1 }],
}));

add(def(B.DIRT, 'dirt', { name: 'Dirt', hardness: 0.5, tool: 'shovel', color: '#7a5232', material: 'grass' }));

add(def(B.STONE, 'stone', {
  name: 'Stone', hardness: 1.6, tool: 'pickaxe', tier: 1, color: '#81818a', material: 'stone',
  drops: [{ id: 'cobble', min: 1, max: 1 }],
}));

add(def(B.COBBLE, 'cobble', { name: 'Cobblestone', hardness: 1.5, tool: 'pickaxe', tier: 1, color: '#7b7b84', material: 'stone' }));

add(def(B.SAND, 'sand', { name: 'Sand', hardness: 0.4, tool: 'shovel', color: '#e3d190', material: 'sand' }));

add(def(B.SANDSTONE, 'sandstone', { name: 'Sandstone', hardness: 1.2, tool: 'pickaxe', tier: 1, color: '#d6c481', material: 'stone' }));

add(def(B.LOG, 'log', {
  name: 'Oak Log', hardness: 1.1, tool: 'axe', color: '#6b4a2a', material: 'wood',
}));

add(def(B.LEAVES, 'leaves', {
  name: 'Leaves', hardness: 0.25, tool: 'axe', opaque: false, color: '#3f7a2c', material: 'grass',
  drops: [{ id: 'apple', min: 1, max: 1, chance: 0.09 }, { id: 'stick', min: 1, max: 2, chance: 0.25 }],
}));

add(def(B.PLANKS, 'planks', { name: 'Oak Planks', hardness: 0.9, tool: 'axe', color: '#a9743f', material: 'wood' }));

add(def(B.COAL_ORE, 'coal_ore', {
  name: 'Coal Ore', hardness: 2.2, tool: 'pickaxe', tier: 1, color: '#3a3a42', material: 'stone',
  drops: [{ id: 'coal', min: 1, max: 2 }],
}));

add(def(B.IRON_ORE, 'iron_ore', {
  name: 'Iron Ore', hardness: 2.6, tool: 'pickaxe', tier: 2, color: '#c9a27c', material: 'stone',
  drops: [{ id: 'iron_ore', min: 1, max: 1 }],
}));

add(def(B.GOLD_ORE, 'gold_ore', {
  name: 'Gold Ore', hardness: 2.8, tool: 'pickaxe', tier: 2, color: '#e8c84c', material: 'stone',
  drops: [{ id: 'gold_ore', min: 1, max: 1 }],
}));

add(def(B.DIAMOND_ORE, 'diamond_ore', {
  name: 'Diamond Ore', hardness: 3.6, tool: 'pickaxe', tier: 3, color: '#5fe0d8', material: 'stone',
  drops: [{ id: 'diamond', min: 1, max: 1 }],
}));

add(def(B.GRAVEL, 'gravel', { name: 'Gravel', hardness: 0.6, tool: 'shovel', color: '#8d8a86', material: 'gravel' }));

add(def(B.WATER, 'water', {
  name: 'Water', solid: false, opaque: false, liquid: true, replaceable: true, hardness: 0,
  color: '#2f6fb5', material: 'water', item: null,
}));

add(def(B.LAVA, 'lava', {
  name: 'Lava', solid: false, opaque: false, liquid: true, replaceable: true, hardness: 0,
  light: 13, color: '#e2591b', material: 'lava', damage: 4, item: null,
}));

add(def(B.BEDROCK, 'bedrock', { name: 'Bedrock', hardness: 999, unbreakable: true, color: '#2b2b33', material: 'stone', item: null }));

add(def(B.GLASS, 'glass', { name: 'Glass', hardness: 0.35, opaque: false, color: '#bfe6ef', material: 'glass' }));

add(def(B.TORCH, 'torch', {
  name: 'Torch', solid: false, deco: true, opaque: false, hardness: 0.05, light: 14,
  color: '#ffb347', material: 'wood', item: 'torch',
}));

add(def(B.SNOW, 'snow', { name: 'Snow Block', hardness: 0.35, tool: 'shovel', color: '#f2f6fa', material: 'snow' }));

add(def(B.CACTUS, 'cactus', { name: 'Cactus', hardness: 0.5, color: '#3f8a3a', material: 'grass', damage: 1 }));

add(def(B.TALLGRASS, 'tallgrass', {
  name: 'Tall Grass', solid: false, deco: true, opaque: false, hardness: 0.03, replaceable: true,
  color: '#5fa63c', material: 'grass', item: null, drops: [{ id: 'wheat_seed', min: 1, max: 1, chance: 0 }],
}));

add(def(B.FLOWER_RED, 'flower_red', {
  name: 'Poppy', solid: false, deco: true, opaque: false, hardness: 0.03, color: '#d1493f', material: 'grass',
}));

add(def(B.FLOWER_YELLOW, 'flower_yellow', {
  name: 'Dandelion', solid: false, deco: true, opaque: false, hardness: 0.03, color: '#f5d24a', material: 'grass',
}));

add(def(B.MUSHROOM, 'mushroom', {
  name: 'Mushroom', solid: false, deco: true, opaque: false, hardness: 0.03, color: '#c9553d', material: 'grass',
}));

add(def(B.STONE_BRICKS, 'stone_bricks', { name: 'Stone Bricks', hardness: 1.6, tool: 'pickaxe', tier: 1, color: '#767681', material: 'stone' }));

export const BLOCK_COUNT = BLOCKS.length;

export function blockById(id) {
  return BLOCKS[id] || BLOCKS[0];
}

export function isSolid(id) {
  return id !== 0 && BLOCKS[id] && BLOCKS[id].solid;
}

export function isOpaque(id) {
  return id !== 0 && BLOCKS[id] && BLOCKS[id].opaque;
}

/** How much light a block absorbs when passing through (1 = clear). */
export function opacity(id) {
  if (id === 0) return 1;
  const b = BLOCKS[id];
  if (!b) return 1;
  if (b.opaque) return 4;
  if (id === B.LEAVES) return 2;
  if (b.liquid) return 3;
  return 1;
}

export const PLACEABLE_BLOCKS = BLOCKS.filter((b) => b && b.item && b.id !== B.AIR && !b.liquid && b.id !== B.BEDROCK);
