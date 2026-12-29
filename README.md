# Frontier

A first-person expedition game in the browser. You cross a procedurally generated, endless continent with nothing but rough directions, searching for a chain of ruins that leads to the City, the walled ruin of a people who vanished, while keeping yourself rested and warm.

## Running

```bash
npm install
npm run dev      # dev server
npm run build    # production build
npm test         # run the quick tests
npm run test:all # run every test, including the slow checks of whole worlds (a couple of minutes)
```

## Controls

| Key | Action |
|---|---|
| `WASD` | Walk (`Shift` to run) |
| Drag, or `←` `→` | Look around (`K` to look without dragging) |
| `C` | Make camp: a fire, your bedroll and something to sit on. In camp, light the fire again once it has burned out |
| Click your bedroll | Rest for two hours, or from 6 PM sleep until dawn. `Esc` or walking gets you up |
| Click the log or stone in camp | Sit down to make something from pelts, or mend the fur clothes you have, which wear out over time. `Esc` or walking gets you up |
| `B` | Build a canoe wherever a few trees stand nearby, pick one up or set it down. Walk into water carrying it to paddle; paddle ashore to get out |
| `V` | Survey with the spyglass; click to drop a named pin, a column of light you can steer by |
| `E` | Eat a cooked steak |
| `N` | Compass and miles-walked counter (`T` resets it) |
| `Q` | Journal: directions, quests and known places |
| `M` | Sketch map, and your bearings. While it's open, `C` takes up the drawing compass, `S` the measuring string and `P` the pins (click to drop one, or on one to delete it), and `Esc` or the same key puts them away |
| `L` | Lantern |
| `P` | Pause, or start a new game |
| `F` | Fly (`Space` up, `C` down), for testing |

A new game opens on the first chapter's title, then on the expedition's camp by the sea. You're walked up through it to the Commodore's tent and in past the sentries, free to look around, and he tells you what you're here to do. Then you take your gear from his table and the floor in front of it, each piece saying how it's used. Page through what he says with the buttons, `Enter` or the arrow keys, or skip it; then `Enter` takes all your gear at once. Each piece's keys work once you have it. If you set out from camp without some of it, you're given it anyway.

## Walking

You walk with a stride: your head rises and sways with each step, you take a moment to get going and to stop, and a walking stick swings and taps the ground. Footsteps sound different on grass, leaf litter, sand, snow, rock, ruins, mud and water, and you leave prints in snow, sand and mud. Trees block your way, deep water slows you, and running leaves you short of breath, more so uphill or through deep water; walking never does. All sound is synthesised in the browser; there are no recordings.
## Finding your way

Your sketch map (M) draws itself as you go: the country near the path you've walked, wider around each place you surveyed from (marked with an x), and the places you know. Drag to move it, scroll to zoom. If you're lost, climb to a hilltop and survey, or reach a place you know: you take your bearings, and notes under the map say roughly which way and how far the nearest places you know lie. A hilltop is anywhere higher than all the ground for about a hundred metres around. From one, you also reckon roughly where the ruins you're looking for lie, however far off, and mark a ? on your map: off by a sixth of the distance or so, and nearer each time you look from closer. While you keep looking through the spyglass, a triangle on the horizon points that way: big when they're close, small but always visible when they're far. If they're behind you or off to the side, it waits at the edge of the screen, pointing the way to turn.

## The world

Every world comes from a name (`?seed=` in the URL, or New game on the pause screen): the same name always makes the same world. Biomes come from elevation and moisture. Rivers carve their own valleys and run nearly level, carrying a canoe downstream, and woods grow in stands of species that suit the ground.

There is one save. It autosaves as you play; starting a new game erases it.
