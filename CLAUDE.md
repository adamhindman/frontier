# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # start Vite dev server (hot reload)
npm run build      # type-check + production build
npm run preview    # serve the production build locally
npm test           # run tests once
npm run test:watch # run tests in watch mode
npm run shot       # screenshots for visual checks (needs `npm run dev -- --port 5199`; usage in scripts/fp-screenshot.mjs)
```

## What this is

A browser-based first-person expedition game. The player crosses a procedurally generated infinite continent, following letters of directions from ruin to ruin towards an ancient capital, while keeping rested and warm. Built with Three.js and Vite + TypeScript. The page is `index.html`; the game is in `src/fp/`.

There used to be a 2D top-down version; it has been removed, along with the fields and rules only it used. Some names still say "tile" for the world's horizontal unit.

## Coordinates

- **Tile space**: horizontal game-world units, continuous (not steps). Y increases southward. Infinite in both axes.
- **Metres**: a tile is `METRES_PER_TILE` (6) metres by default, adjustable in the Tuning panel. Terrain heights are metres, sea level 0. The world group's scale converts tile-space geometry to metres.

## Shared modules (`src/`)

DOM-free rules, unit-tested.

- `noise.ts` — seeded simplex fields: elevation, moisture, river (domain-warped ridged noise; near 0 on a river line) and lakes (blobs). Each seeded via `hashString(seed + suffix)`.
- `biomes.ts` — `getBiome(elev, moist)` threshold lookup for land (water comes from `terrain.ts`), and `BIOMES`: per-biome properties (ground colour and shading range, speed, energy drain, timber). To add a per-biome property, extend `BiomeProperties` and fill in every entry. Air temperature is `computeAmbientTemp()` in `worldQueries.ts`.
- `playerStats.ts` — `PlayerStats`, `createStats()`, `updateStats()` (energy, warmth, health, timed actions, being wet), and labels for warmth. Hunger, thirst and morale were removed, to come back later in a different form; see git history. Counts its own 120-second day; `expedition.ts` scales real time to it. Loading a save keeps only the fields `createStats()` has.
- `survival.ts` — travel speed, rest, campfire rules, `TREELINE_ELEV`.
- `weather.ts` — Markov-chain weather (`createWeatherSystem(weatherSeed)`; the seed is random per game, not the world seed), `resolveWeatherForTemp()`, `getWeatherEffects()`.
- `ruins.ts` — where the ruins chain and capital lie, and ruin names. `quests.ts` — small event-driven quest engine. `artifacts.ts` — artifact definitions. `worldQueries.ts` — compass and approximate-location wording, and `computeAmbientTemp()`.

## The game (`src/fp/`)

- `terrain.ts` — pure height, water level, wetness and biome from the noise fields. Rivers carve the land rather than lying on it: along a river line the elevation is lowered towards a valley floor that follows only the continental swell (`riverTuning.floorRise` of it, never below `FLOOR_MIN`), so water runs nearly level; valleys are flat across the channel and their sides climb at a capped slope (`SIDE_SLOPE`, scaled by how fast the river noise changes there), so the deeper they cut the wider they are. Height comes from the broad octaves of the elevation; the finest is added back as at most a few metres, or every ripple in high country would be a cliff. Trees don't grow on ground steeper than about 38°. Rivers give out above `RIVER_ENDS` and their valleys close into the hills. Lakes form in flat basins near valley-floor level. Water eases to sea level at the coast by local elevation, so the sea never stands above a beach. `terrain.test.ts` checks river slopes, dry shores, valleys and the absence of cliffs.
- `terrainMesh.ts` — quadtree level-of-detail mesh. Geometry is in tile units horizontally and metres vertically.
- `expedition.ts` — headless survival simulation wrapping `updateStats()`. A day is 600 real seconds (`SECONDS_PER_DAY`); `playerStats.ts`'s own 120-second day is scaled to it.
- `environment.ts`, `weatherFx.ts`, `campfires.ts` — visuals only. `hud.ts` fills in markup from `index.html`.
- `journey.ts` — headless quest state: ruins chain, known places, naming, letters. Legs are 10, 25, 35, 50, then 80 miles to the capital (`RUINS_LEG_MILES`, `CAPITAL_LEG_MILES`). Only artifacts that work in first person are awarded (`WORKING_ARTIFACTS`).
- `landmarks.ts` — the library of features to navigate by (`LIBRARY`: kinds, variants, wording, where each can stand) and where they stand. Scattered everywhere, so meeting one doesn't mean you're on the route. `reach` is how far off a kind can be recognised; directions use all three, since the spyglass can pick out small things. `water` kinds stand only in water, `forest` kinds are tall enough for woods, `chance` makes the strangest ones rare. Variants must differ in shape, not just colour.
- `landmarkShapes.ts` — the model for each variant, put together with `modelBuilder.ts`. To add a landmark: an entry in `LIBRARY` plus a shape under the same ids. `landmarkShapes.test.ts` checks that models are as tall as the library says. `landmarkModels.ts` shows those in view.
- `landmarks.html` (dev server only, `gallery.ts`) — pictures of every landmark with its wording, by day or after dark.
- `trees.ts` — five species, each tree tinted on its own. Dense in forests (`PER_TILE`); cells beyond `NEAR_CELLS` draw simpler shapes. `speciesAt()` scores each species for the ground (height, moisture, nearness to water, biome), adds a slow noise field per species so one wins over a whole stand, and lets a few strays be the runner-up. `densityAt()` is a slow field that scales the biome's trees per tile, averaging 1, so woods run from thick to thin. `treeTuning` (stand size, stand vs ground, strays, thick vs thin, thicket size) is in the Tuning panel under Woods.
- `route.ts` — `planRoute()` writes the directions for one leg as a chain of landmarks, each hidden from the one before, and places those landmarks plus some lookalikes. The player gets only an eight-point heading and a distance to the nearest five miles, never a time, and is meant to wander and search. What's written must still be true, and `firstSights()` checks that people going roughly the right way come within sight of the next landmark; `route.test.ts` checks every leg of several worlds. Water is no obstacle to a route: canoes are planned.
- `features.ts` — natural stops the planner can use instead of a landmark: a lone peak (at least 30 m above everything 40 tiles off, and the highest for 60 tiles with no rival within 2 m) or a large lake with no other sizeable lake within 200 tiles. Found in the land, not placed, so they're as common as the land makes them (about one stop in fifteen). `route.stops` lists each stage's stop, landmark or natural; `route.landmarks` only the models to place. A peak needn't be hidden from the stage's start: it's meant to be made for from afar.
- `country.ts` — what the land is like along each stage, added to its directions: rivers and streams crossed, lakes and open water in the way, broad bands of country (woods, open grassland, hills…), a long climb or descent, and what the goal stands in. Read by walking the stage five times a little either side of the straight line; only what at least four walks agree on is said, at most two remarks a stage. `route.test.ts` checks the remarks are true of the land.
- `journey.routes` plans all five legs together at load, so their landmarks don't clash. `journey.letters` is what the player has found, newest first, worded with the names they've given. They're recomputed, not saved, so changing the terrain, landmark library or planner changes the letters and landmarks of games in progress.
- The HUD shows no heading, position or distances. `N` shows the compass and a counter of miles walked, reset with `T`. `V` is only a spyglass: no bearings.
- `solids.ts` — collision and standing surfaces for ruins, landmarks and stepping stones.
- `crossings.ts` — stepping stones across rivers and lakes, at most one per 60-tile cell, at the narrowest place (rivers before lakes; none near the sea). Found from the land, built around you as you go (`Crossings.update`). You cross dry-shod at walking pace: `main.ts`'s `onStone()` overrides wading, getting wet, paddling and footsteps, and `expedition.dryFooting` treats the ground as land. What you stand on is an unseen strip 1.6 m wide (`solid`); what you see is a few staggered stones along it, some missing (`stones`). No segment is more than 0.5 m above the next, so steep banks become steps. `crossings.test.ts` walks every crossing both ways.
- `ruinSites.ts` — ruins as lists of blocks used for both the mesh and collision. `sight.ts` — ray-to-ground and line-of-sight tests.
- `modal.ts` — queued dialogs for story text and naming; the game pauses while one is open.
- Walking: `main.ts` eases your velocity towards where you're heading (a canoe glides on). `gait.ts` is the stride: footfalls, the head's rise, sway and nod (`gaitTuning.bob`, "head bob" in Tuning), and `exertion()`, how winded you are, shown as `#winded` darkening the view's edges. Tree trunks block you (`Trees.blocks`); wading pace follows depth (`wadingPace` in `expedition.ts`); feet sink into snow.
- `body.ts` — the walking stick, planted every other step, and legs and boots under you; turns with you but doesn't tilt with your gaze. `footprints.ts` — prints in snow, sand and mud, fading over four minutes.
- `sound.ts` — all sound, synthesised with Web Audio from noise and tones: footsteps by ground (`groundUnderfoot()` in `main.ts`), stick taps, paddle strokes, breathing, and ambient wind, water, rain, thunder, fire, birds and crickets from `Surroundings`, which `main.ts` samples around you a few times a second. Starts on the first click or key.
- Surveying (`V`) zooms the camera as a spyglass. Looking at ruins marks them as spotted. A click drops a pin where the crosshair points (wherever the click was) and asks for its name.
- `pins.ts` — each pin (a place with a `pin_` id, saved with the journey) is a soft column of light 150 m tall in the pin's colour, turned to face the viewer, with its name floating 9 m up. Colours go red, green, blue, purple in turn (`PIN_COLORS` in `journey.ts`): each new pin takes the one after the last pin's, and keeps it. Both are world objects: they shrink with distance, hide behind hills and trees, and fade out between 55% and 100% of the sight range. Outside survey, clicking a column or its name (`Pins.pick`, in screen space, then a line-of-sight check) opens Rename / Delete; delete asks to confirm. While surveying, the names hide and the spyglass's own clickable labels take over.
- `E` names ruins you have reached, `Q` opens the journal (letters, known places), `M` the map (with your bearings under it; the two take turns), `L` lights the lantern.
- `sketch.ts` — the sketch map's record, saved with the game: your track (on foot or paddling, not flying), an x wherever you surveyed, and notes of your bearings: rough way and distance to the nearest places you know, taken when you survey from a hilltop (`isLookout`) or arrive at a known place. Surveying from a hilltop also puts a ? (`Sketch.guess`) about where any rumoured ruins lie, however far and whether or not in sight (`reckonRuins()` in `main.ts`): a way out for a lost player. It's off by about a sixth of the distance; a nearer look moves it, and it goes once you've spotted them. For the rest of that survey, a triangle over the horizon (`#pointers`, `updatePointers()`) points the same way, taller the nearer (`POINTER_PX`), never under 14 px; out of view, it sits at the screen's edge on the side to turn towards, pointing sideways. `mapView.ts` draws it in the map panel (`#map-panel`): only country within `SEEN_RADIUS` of your track or `SURVEY_RADIUS` of a survey, inked on parchment with shores and contours, plus the places you know. No "you are here", though your track ends where you are.
- Canoes (`B`): `expedition.ts` has the rules. A canoe is built where at least three trees stand within 50 m (`Trees.countNear`, given to `expedition.treesNear`; with trees turned off, biome timber ≥ 3) over eight hours of daylight work; stopping, walking off or nightfall leaves it half-built, to resume later. Canoes on land are `expedition.canoes`; the one you carry or paddle is `stats.canoes`. Walking into water carrying it puts you in it (seated, dry, faster); paddling onto land leaves it at the water's edge (`beach()`). `terrain.flow()` is the river current: along the river line (from the river noise's structure tensor), towards lower country by the continental swell so level rivers still flow, faster where the water falls; none on lakes or the sea. `canoes.ts` draws them: on land, under you, or overhead while carried.
- `save.ts` — a single autosave. Saving any world replaces it, and New game erases it, so there is only ever one game to resume.

The cursor stays visible: dragging looks around, and K toggles captured-mouse look. Losing window focus pauses. P pauses and opens the Tuning panel (scale, speed, head bob, volume, view distance, time, weather, trees, New game).

Test URL params (listed at the top of `src/fp/main.ts`): `seed`, `x`, `y`, `yaw`, `pitch`, `hour`, `weather`, `fly` (metres up), `mpt`, `vs`, `run` (start unpaused, ignoring the save), `near=ruins_0` (or `capital`, `leg0_mark0`, `leg0_peak1`, `leg0_lake1`, `leg0_decoy0`) to start beside a site, `away` for how many metres south of it, and `canoe` to start carrying a canoe.

Not built yet (the 2D game had them; see git history before its removal): structures other than campfires and canoes, animals, hunting, settlements, rivals, and the robot and coil artifacts.

To do: ancient roads, built by the ruined civilization. Rare: most of the world has none in sight. The network is worked out locally and the same every visit (an end or two per region, such as a ruin or crossroads, joined to neighbours along the easiest ground). Roads may simply peter out into grass or forest. They look like Roman roads, cobbled; in places many stones remain, in others very few. Where a road meets water it crosses there, as stepping stones or a raised causeway, rather than at the narrowest place (`crossings.ts`). Possibly faster going on a road, and directions like "follow the old road north".

To do: tributaries. Each river is the zero line of one noise field (`sampleRiver` in `noise.ts`), so rivers never branch or join. Giving them tributaries that meet would make forks possible as natural stops in the directions ("where two rivers meet"); moving the land is fine. River mouths and sources were tried as stops and dropped: with nothing like them allowed within five miles, hardly any qualify.
