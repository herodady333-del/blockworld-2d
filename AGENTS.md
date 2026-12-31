# BlockWorld 2D

A complete 2D side-scrolling sandbox survival game (Minecraft-inspired) written in plain
JavaScript ES modules on a custom Canvas2D renderer. No build step, no network assets:
all pixel art, lighting, audio and music are generated procedurally at runtime.

## Run it

```bash
python3 game/serve.py --bind 0.0.0.0   # static server on http://127.0.0.1:12000
```

`game/` is the whole application (index.html + css + js). It is served directly; there is
no bundling or transpiling step. Open the page and press **New World**.

## Layout

```
game/
  index.html            canvas + all UI screens (menu, settings, pause, inventory, death)
  css/style.css         pixel-art UI styling
  js/main.js            Game: state machine, loop, input handling, mining/placing, render pipeline
  js/core/              util, noise, input, audio (WebAudio synth), save (localStorage), inventory
  js/data/              blocks (ids/properties/drops), items (tools/food), recipes
  js/world/             worldgen (biomes, caves, ores, trees), world (chunks, mods, time), lighting
  js/gfx/               procedural textures, chunk canvases, sky/parallax, light overlay, particles, character art
  js/entities/          player, mobs, item drops, shared tile physics
  js/ui/ui.js           DOM HUD, hotbar, inventory drag/drop, crafting list, screens
```

## Invariants worth remembering

- World coordinates are in pixels; `TILE = 16`, chunks are `16x16` tiles, world height is
  192 tiles, sea level is tile 100. Block ids are stored in `Uint8Array` chunk data.
- `moveBody()` (entities/physics.js) resets `body.onGround` every call and re-detects it, so
  never cache `onGround` across frames.
- Chunk light is computed lazily with a padded 44x44 flood fill (`world/lighting.js`) and
  cached; `world.setBlock` marks the chunk and its border neighbours dirty. The renderer
  samples one light value per tile into a tiny grid and upscales it with smoothing — do not
  draw per-chunk light canvases (that caused visible seams).
- Every player edit is recorded in `world.mods` (keyed by chunk + local index) so chunks can
  be pruned and regenerated deterministically; saves only store the mods plus player state.
- Textures are procedural (`gfx/textures.js`); variants are picked deterministically per tile
  via `Textures.variant(id, wx, wy)`.
- Sound is synthesised (`core/audio.js`); the AudioContext is created on the first user gesture.

## Verification

Headless Chromium + CDP (Node's built-in WebSocket) is used to drive real gameplay:

```bash
chromium --headless=new --no-sandbox --window-size=1280,720 \
  --remote-debugging-port=9222 http://127.0.0.1:12000/ &
```

`window.__blockworld` exposes the live `Game` instance for assertions
(`state`, `player`, `world`, `inventory`, `mobs`, `drops`, `stats`).
