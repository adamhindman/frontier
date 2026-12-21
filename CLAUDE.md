# CLAUDE.md

## Commands

```bash
npm run dev        # Vite dev server
npm run build      # type-check + production build
npm test           # run tests once
npm run shot       # screenshots (needs `npm run dev -- --port 5199`; see scripts/fp-screenshot.mjs)
```

## What this is

A browser first-person expedition game (Three.js, Vite, TypeScript). The player crosses a procedurally generated, infinite continent, following letters of directions from ruin to ruin towards an ancient capital, while staying rested, warm and fed. The page is `index.html`, and the game is in `src/fp/`. The world is the same for the same seed. Most of it is recomputed rather than saved, so changing terrain, the landmark library or the planner changes games already in progress.

- **Tile space**: horizontal units, Y southward. A tile is `METRES_PER_TILE` (6) metres. Heights are in metres, with sea level at 0. Some names still say "tile" from an old 2D version.
- `src/`: DOM-free, unit-tested rules. Noise fields, biomes (to add a property, extend `BiomeProperties` and fill in every entry), player stats, survival, weather, ruin placement and names, quests, and `worldQueries.ts`.

## Conventions

- **On-screen messages** are only for what the player can't see, or needs to know, such as why something can't be done. Never announce that something went as expected.
- **Story text** never pauses the game. It goes through `tell()` / `hud.announce`, a box at the top of the screen that fades. `modal.ts` is only for New game and for choosing what to make.
- **The HUD** shows no heading, position or distances. Directions give only an eight-point heading and a distance rounded to five miles.
- **The mouse** is captured while playing (`syncMouse()` in `main.ts`). Anything new that needs the cursor must count in `wantsCapture()`.
- **Anything on the ground** takes its height from `drawnHeight()` in `terrain.ts`, not `sample()`, or it floats over ridges.
- **Test URL parameters** are listed at the top of `src/fp/main.ts`, for example `seed`, `x`, `y`, `day`, `hour`, `weather`, `run`, `near=…`, `away`. `animals.html`, `landmarks.html`, `people.html` and `village.html` are dev-only galleries.
- **Named places** use an invented late-Roman/Byzantine-sounding language (`randomRuinName` in `ruins.ts`). Pins have colours, never names.

## Key modules (`src/fp/`)

- `terrain.ts`: height, water, biome and river `flow()`. Rivers carve their valleys. `terrain.test.ts` checks slopes, shores and that there are no cliffs.
- `journey.ts`: the quest state and its order of work. Ruins are placed, then roads (`journey.roads`), then directions (`route.ts` `planRoute()`). Directions use landmarks (`landmarks.ts` `LIBRARY` and `landmarkShapes.ts`; adding one needs both), natural stops (`features.ts`) and road stops (`roadStops.ts`). `country.ts` describes the land along each stage. `route.test.ts` checks that every leg can be followed and is described truly.
- `ruinSites.ts`: ruins as blocks, used for both the mesh and collision. To add a kind, append it to `RUIN_KINDS` and lay it out with `squared()`. Give it its own `ruinSites.<kind>.test.ts` that calls `testCarvings(kind)`. `ruinKinds.ts` describes the ruins without Three.js, for roads. `readable.ts` keeps only carving spots that a player can reach.
- `roads.ts`, `roadModels.ts`, `roadCrossings.ts` and `roadWater.ts`: the ancient roads, how they're drawn, and what's left where they cross water.
- `crossings.ts`: stepping stones. `solids.ts`: collision. `climb.ts`: climbing out of water.
- `expedition.ts`: survival rules, camp, canoes and wading. `current.ts`, `paddling.ts` and `undertow.ts` cover river currents, the canoe, and being swept under. Being swept under can't kill you: it never takes health below 25.
- `herds.ts`, `animalShapes.ts`, `animalMotion.ts` and `animalModels.ts`: herds, wolves and rabbits. Each kind's temperament is in `HERDS`. Rabbits live in warrens (`warrenIn`, a finer grid than herds) and go down their burrows; grass is cropped short round warrens. Distances are set for play, not realism. `birds.ts` holds the flocks (`BIRDS`), and `wildlife.ts` the fireflies, fish and raptors. None of these are saved.
- `stealth.ts`: how plainly animals see and hear you (`presence()`), as multiples of each kind's `wary` distance: 2 for walking upright in the open. `herds.sight` in `main.ts` finds what hills, ruins and trees hide from each animal. Herds grow suspicious (`herd.suspicion`) until they bolt. There's no meter: you read it from the animals. X crouches, which lowers only the camera; `player.eye` stays at standing height. `new Herds().update()` without a presence uses the distances in `HERDS` as they are.
- `inventory.ts`: what's in your pack, as counts (`ITEMS`, `STARTING_GEAR`). Saved. Canoes aren't in it.
- `rifle.ts` (handling, `rifleTuning`), `rifleModel.ts` (the model, drawn by its own camera on layer 1, through `nearView.ts`, over the world), `gunsmoke.ts` and `animalHits.ts`: hunting. `fireRifle()` in `main.ts` finds what the ball strikes. Hits are tested against the animal's model as posed, so `posed()` in `animalHits.ts` must match the shader in `animalModels.ts`. `WOUNDS` in `herds.ts` says what each hit does; a wounded animal becomes a herd of its own, and kills aren't saved. Any new light in the scene must be there before `nearView.lightWith()`.
- `harvest.ts`: what each animal gives (`HARVEST`; a new animal needs an entry) as `meat` and `pelts` in the pack, not told apart by species, and how long it takes. `expedition.ts` times it (`startHarvest`), `harvest()` in `main.ts` starts it when you click a carcass, and `remains.ts` draws the bones and blood left. Remains aren't saved.
- `cooking.ts`: steaks on the flat stone in a campfire's ring, raw, then cooked, then burnt, on the game's clock (so resting burns them). Clicking the stone lays one, if you have meat; clicking a steak takes it. They're kept in their `Campfire` in `expedition.ts`, so they're saved. When the fire goes out or you leave it, `onStoneCleared` puts all but the burnt back in the pack. `steakModel.ts` has the stone and steak, and `campfires.ts` draws and picks them.
- `../weather.ts` and `../playerStats.ts`: seasons are 15 days, and `seasonTemp()` is what each adds to the temperature. A fire is worth `FIRE_HEAT` degrees, not endless warmth: on a winter night you also need fur clothes or a fur bedroll. `expedition.test.ts` ("through the seasons") says which nights each is enough for.
- `crafting.ts`: things you make in camp (`PROJECTS`; a new one also needs an entry in `ITEMS`), and `Workshop`, which spends pelts evenly as the work goes on and keeps what's unfinished (saved). You click the seat (a log or stone, `findSeat` in `campSite.ts`), sit and choose (`sitDown`, `chooseWork` in `main.ts`). `startCraft` in `expedition.ts` times it on the game's clock, which runs `CRAFT_PACE` times faster meanwhile, and needs daylight, a fire or your lantern. Owning one is wearing it (`insulation()`), and only the first counts. `workView.ts` shows the work in your lap: each `Method` has a `Bench` there and a sound in `sound.work()`. Sewing is the only one so far.
- Resting is only in camp: you click your bedroll (`turnIn` in `main.ts`, `repose.ts`). `campModel.pick()` finds the bed or seat under the pointer.
- `walkingStick.ts`: the stick, all you see of yourself.
- `../hunger.ts`: hunger, as hours since you were full (`stats.hunger`), its stages, what weakness does (`WEAKNESS`) and what a steak is worth. It has no meter: `Stomach` says when your stomach rumbles or growls (`sound.stomach`). `eat()` in `main.ts` (E) eats cooked meat. Conditions such as wet, hungry and starving are icons in the vitals panel (`showConditions` in `hud.ts`); the hunger icon changes only once the noise that begins a stage has ended.
- `trees.ts`, `grass.ts`, `debris.ts`: ground cover. Nothing here is saved.
- `environment.ts`: the sky (`SKY_KEYS`, `skyAt()`), and the ground and plant materials. `sound.ts`: all sound, synthesised with Web Audio.
- `renown.ts`: the score. Finds (landmarks, lone peaks (off the route only if snow-capped), large lakes, ruins, the capital) are sighted through the spyglass for part of their worth, and discovered up close for the rest, and named then. `naturalFinds.ts` finds peaks and lakes anywhere. Wired up in `main.ts` (`sightFinds`, `findUnder`, `creditPlace`).
- `peoples.ts`, `peopleShapes.ts`, `peopleMotion.ts`, `peopleModels.ts`, `homeShapes.ts` (the chief's house) and `humbleHomes.ts` (everyone else's): the four nations, how they dress and move, and their houses. `aurenniVillage.ts`, `harganVillage.ts`, `lethmariVillage.ts` and `brennoiVillage.ts` are whole villages, meant to be rare, and `homesteads.ts` has the same nations' homes for one or two families, meant to be common; the homesteads are laid out by hand, for `village.html`, but each nation's villages differ with each seed: `aurenniPlan.ts`, `brennoiPlan.ts`, `harganPlan.ts` and `lethmariPlan.ts` lay them out, with paths trodden between everything by `villagePlan.ts` (the Lethmari's are mostly planks, a tree of walks out over a lake, or a little way out and then along a river's bank; the Aurenni's chief lives up on an old temple's podium, the only ground in a village that isn't level), and `aurenniProps.ts`, `brennoiProps.ts`, `harganProps.ts` and `lethmariProps.ts` draw what's in them. `village.ts` is what they all share (routines, riders, animals, collision), `waterside.ts` what those on the water do (the lake, decks, boats, ducks; the surface is at y = 0), `woodland.ts` what those in deep forest do (trees, thickets, bees, things that swing) and `villageProps.ts` what's found in any. Each nation will have many villages, so nothing in one may be the only place or thing of its kind: the Brennoi build round an oak, not the oak. They mustn't resemble any real people, and no nation has a complexion of its own.
- `settlements.ts`: where villages and homesteads are in the world, one at most to a cell of each size's grid (`GRIDS`), at the spot in it that needs least easing, or none: rarer rather than forced. Nations mix, each to the land it suits; the Lethmari go out from the shores of still water or slow rivers, though only in some cells (`LETHMARI`), since slow rivers are everywhere; as the world's lakes are small, their villages are mostly laid out along rivers (`planLethmari(seed, river)`). Villages are built level, so on land each sits on a terrace: `eased()` levels the ground within its reach and blends it back over a ring, and `main.ts` puts that into `terrain` (`land` is the land as it was, which ruins, roads and landmarks are placed on, and which settlements keep off). `settlementModels.ts` builds those near you, copies their collision into the world's, and shows the smoke of those further off. A village built in the world is given the real ground through `Village.laying` (village.ts); in `village.html` nothing changes.
- `masonry.ts`: the ancients' stonework, shared by every built landmark and what the Aurenni live in, so they look like the same people's work.
- `save.ts`: a single autosave.

## Not built yet

Bears, snares and fishing, trade, snow lying on low ground in winter, shooting birds, finding more cartridges, anything to do with the people in villages (talking, trade, reputation), rivals, structures other than camps and canoes, and the robot and coil artifacts. Possible later for roads: faster going on them, and one to the capital.
