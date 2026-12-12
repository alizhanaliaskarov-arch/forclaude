# Realistic Car Parking Simulator

3D parking simulator on **Three.js + Vite**. This is **stage 1**: the scene foundation.
There is no car or gameplay yet.

## Run

```bash
npm install
npm run dev      # dev server at http://localhost:5173 (also on your local network, for a phone)
npm run build    # production build into dist/
npm run preview  # serve the build at http://localhost:4173
```

Add `?q=low` or `?q=high` to the address to force a quality preset. By default phones use `low`.

## Stage 1 includes

- PerspectiveCamera with orbit controls:
  - mouse: left button rotates, right button or WASD pans, wheel zooms to the cursor;
  - touch: one finger rotates, two fingers zoom and pan;
  - the camera cannot go below the ground or leave the area;
  - a "Сбросить вид" button returns to the starting view.
- Physical sky, sun with soft shadows, sky light and reflections (PMREM environment), and horizon fog.
- A 100 × 72 m asphalt lot: 231 stalls with markings, arrows, accessible bays and wheel stops. Around it: curbs, sidewalk and an access road.
- Surroundings: lawn, street lamps, trees, buildings and hills on the horizon.
- Procedural textures for asphalt, concrete and grass (colour, normal and roughness maps), so the project ships no image files.
- Adaptive resolution that lowers the pixel ratio when FPS drops, with phone and tablet support:
  - safe areas and portrait/landscape layouts;
  - handling of a lost WebGL context.

## Structure

```
index.html              page, HUD markup
vite.config.js          relative base, dev server on the LAN
src/main.js             entry: WebGL check, starts the game
src/core/Game.js        renderer, scene, camera, main loop, resize
src/core/Quality.js     device detection, quality presets, adaptive resolution
src/world/SkyEnvironment.js  sky, fog, environment map
src/world/Lighting.js   sun + hemisphere light, shadows
src/world/ParkingLot.js asphalt, markings, wheel stops, curbs, sidewalk, road (exposes stall positions)
src/world/Surroundings.js  grass, lamps, trees, buildings, hills
src/world/textures.js   procedural textures
src/controls/CameraController.js  orbit camera
src/ui/Hud.js           FPS, hints, reset, loading and error screens
src/styles/main.css     styles
```

Units are metres. `window.__game.stats()` in the console shows draw calls, triangles and the quality preset.
