# BlockWorld 2D

A complete, playable 2D side-scrolling sandbox survival game inspired by Minecraft, written in
plain JavaScript ES modules on a custom Canvas2D renderer. No build step, no dependencies, no
external assets — every texture, light, sound and music note is generated procedurally at runtime.

![gameplay](docs/screenshot-day.png)

## Play

```bash
python3 game/serve.py          # http://127.0.0.1:12000
```

Or serve the `game/` folder with anything that speaks HTTP (`python3 -m http.server 8000` inside
`game/`). ES modules require a server — opening `index.html` from the filesystem will not work.

### Controls

| Input | Action |
| --- | --- |
| `A` / `D` | Move |
| `Space` | Jump (hold in water to swim) |
| `Shift` | Sprint |
| Left mouse | Mine / attack |
| Right mouse | Place block / eat |
| `1`–`9` | Select hotbar slot |
| `E` | Inventory & crafting |
| `Esc` | Pause |

## Features

**World** — Procedural terrain across five biomes (plains, forest, desert, snowy taiga,
mountains) with caves, ore veins (coal, iron, gold, diamond), water and lava pools, oak and pine
trees, grass and flowers. Chunks are baked into offscreen canvases, lit with a flood-filled light
grid and pruned once they leave the view, so exploration stays at 60 fps.

**Player** — Gravity, coyote-time jumps, sprinting, swimming, fall damage, per-state pixel
animations, held-item rendering, health with damage sources, death screen with run stats and
respawn at the world spawn.

**Mining & building** — Hardness per block, tool tiers and durability, mining progress with a
crack overlay, particle debris, drops that pop out and magnetise into the inventory, and block
placement with a ghost preview and reach limits.

**Inventory & crafting** — 27-slot inventory plus a 9-slot hotbar, stacking, drag-and-drop with
stack splitting, and a recipe panel with categories covering wood processing, stone and iron
tools, weapons, torches, glass, bricks and more.

**Survival** — A full day/night cycle drives a sky palette, sun/moon/stars, ambient light and
hostile spawns. Husks, slimes and crawlers path toward the player, attack, take knockback and
drop loot. Torches and the player aura light caves.

**Presentation** — Parallax hills and clouds, birds, screen shake, hit flashes, damage numbers,
a WebAudio-synthesised soundtrack plus mining, placing, footstep, hurt, mob and UI sounds.

**Persistence** — World seed, modified tiles, inventory, position, stats and settings are saved to
`localStorage`; Continue resumes exactly where you left off.

## Layout

```
game/
  index.html          canvas + every UI screen (menu, settings, pause, inventory, death)
  css/style.css       pixel-art UI styling
  js/main.js          state machine, loop, input, mining/placing, render pipeline
  js/core/            util, noise, input, audio synth, save, inventory
  js/data/            blocks, items/tools, recipes
  js/world/           worldgen (biomes, caves, ores, trees), world chunks, light data
  js/gfx/             textures, chunk canvases, sky/parallax, lighting, particles, character
  js/entities/        player, mobs, item drops, shared tile physics
  js/ui/ui.js         HUD, hotbar, inventory drag/drop, crafting, screens
```

See `AGENTS.md` for architecture notes and the invariants that keep the renderer fast.
