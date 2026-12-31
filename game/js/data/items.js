import { BLOCKS, B } from './blocks.js';

/**
 * Unified item registry. Block items are derived from the block table; tools and
 * materials are declared here. Inventory slots hold { id, count, dur }.
 */

export const TOOL_TYPES = {
  pickaxe: { label: 'Pickaxe', verb: 'mining stone' },
  axe: { label: 'Axe', verb: 'chopping wood' },
  shovel: { label: 'Shovel', verb: 'digging' },
  sword: { label: 'Sword', verb: 'fighting' },
};

const tool = (id, name, type, tier, speed, damage, durability, matColor, matDark) => ({
  id,
  name,
  maxStack: 1,
  tool: { type, tier, speed, damage, durability },
  icon: 'tool',
  art: { type, matColor, matDark },
  desc: `${TOOL_TYPES[type].label} · ${durability} uses`,
});

export const ITEMS = {
  stick: { id: 'stick', name: 'Stick', maxStack: 99, icon: 'item', art: { kind: 'stick' } },
  coal: { id: 'coal', name: 'Coal', maxStack: 99, icon: 'item', art: { kind: 'coal' } },
  iron_ore: { id: 'iron_ore', name: 'Raw Iron', maxStack: 99, icon: 'item', art: { kind: 'ore', color: '#d8b08c', dark: '#a97f5c' } },
  iron_ingot: { id: 'iron_ingot', name: 'Iron Ingot', maxStack: 99, icon: 'item', art: { kind: 'ingot', color: '#e6e6ea', dark: '#a9a9b4' } },
  gold_ore: { id: 'gold_ore', name: 'Raw Gold', maxStack: 99, icon: 'item', art: { kind: 'ore', color: '#f0d058', dark: '#b89a30' } },
  gold_ingot: { id: 'gold_ingot', name: 'Gold Ingot', maxStack: 99, icon: 'item', art: { kind: 'ingot', color: '#ffd75e', dark: '#c9a02c' } },
  diamond: { id: 'diamond', name: 'Diamond', maxStack: 99, icon: 'item', art: { kind: 'gem', color: '#5fe0d8', dark: '#2fa8a2' } },
  apple: { id: 'apple', name: 'Apple', maxStack: 99, icon: 'item', art: { kind: 'apple' }, food: { heal: 4 }, desc: 'Restores 2 hearts' },
  rotten_flesh: { id: 'rotten_flesh', name: 'Rotten Flesh', maxStack: 99, icon: 'item', art: { kind: 'flesh' }, food: { heal: 2 }, desc: 'Restores 1 heart · not tasty' },
  slimeball: { id: 'slimeball', name: 'Slimeball', maxStack: 99, icon: 'item', art: { kind: 'slime' } },

  wood_pickaxe: tool('wood_pickaxe', 'Wooden Pickaxe', 'pickaxe', 1, 2.6, 2, 60, '#b07b45', '#7d5127'),
  stone_pickaxe: tool('stone_pickaxe', 'Stone Pickaxe', 'pickaxe', 2, 4.2, 3, 130, '#8d8d96', '#5d5d66'),
  iron_pickaxe: tool('iron_pickaxe', 'Iron Pickaxe', 'pickaxe', 3, 6.4, 4, 250, '#e2e2e8', '#a3a3ae'),
  diamond_pickaxe: tool('diamond_pickaxe', 'Diamond Pickaxe', 'pickaxe', 4, 9, 5, 900, '#5fe0d8', '#2fa8a2'),

  wood_axe: tool('wood_axe', 'Wooden Axe', 'axe', 1, 2.6, 3, 60, '#b07b45', '#7d5127'),
  stone_axe: tool('stone_axe', 'Stone Axe', 'axe', 2, 4.2, 4, 130, '#8d8d96', '#5d5d66'),
  iron_axe: tool('iron_axe', 'Iron Axe', 'axe', 3, 6.4, 5, 250, '#e2e2e8', '#a3a3ae'),

  wood_shovel: tool('wood_shovel', 'Wooden Shovel', 'shovel', 1, 2.6, 2, 60, '#b07b45', '#7d5127'),
  stone_shovel: tool('stone_shovel', 'Stone Shovel', 'shovel', 2, 4.2, 2, 130, '#8d8d96', '#5d5d66'),
  iron_shovel: tool('iron_shovel', 'Iron Shovel', 'shovel', 3, 6.4, 3, 250, '#e2e2e8', '#a3a3ae'),

  wood_sword: tool('wood_sword', 'Wooden Sword', 'sword', 1, 1.5, 4, 60, '#b07b45', '#7d5127'),
  stone_sword: tool('stone_sword', 'Stone Sword', 'sword', 2, 1.5, 5, 130, '#8d8d96', '#5d5d66'),
  iron_sword: tool('iron_sword', 'Iron Sword', 'sword', 3, 1.5, 6, 250, '#e2e2e8', '#a3a3ae'),
  diamond_sword: tool('diamond_sword', 'Diamond Sword', 'sword', 4, 1.5, 8, 900, '#5fe0d8', '#2fa8a2'),
};

// Block items: every block with an `item` id becomes a placeable item.
for (const b of BLOCKS) {
  if (!b || !b.item) continue;
  if (ITEMS[b.item]) continue;
  ITEMS[b.item] = {
    id: b.item,
    name: b.name,
    maxStack: b.stack,
    icon: 'block',
    block: b.id,
    desc: b.liquid ? '' : 'Placeable block',
  };
}

export const HAND = {
  id: 'hand',
  name: 'Hand',
  tool: { type: 'none', tier: 0, speed: 1, damage: 1, durability: Infinity },
};

export function getItem(id) {
  if (!id) return null;
  return ITEMS[id] || null;
}

export function itemName(id) {
  const it = getItem(id);
  return it ? it.name : id;
}

export function itemBlock(id) {
  const it = getItem(id);
  return it && it.block !== undefined ? it.block : null;
}

export function maxStack(id) {
  const it = getItem(id);
  return it ? it.maxStack : 99;
}

export function toolOf(item) {
  if (!item) return HAND.tool;
  const it = getItem(item.id);
  if (it && it.tool) return it.tool;
  return HAND.tool;
}

export const ALL_ITEM_IDS = Object.keys(ITEMS);
export const PLACEABLE_ITEM_IDS = ALL_ITEM_IDS.filter((id) => ITEMS[id].block !== undefined);
export { B };
