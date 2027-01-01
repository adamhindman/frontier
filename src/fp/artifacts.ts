// What the ancients left that still works: which there are, what each costs from
// a trader, and which ruins and traders have one. They're machines, never magic,
// and nothing says how they work or who made them. Their names and notes are in
// ITEMS (inventory.ts), as they're in your pack once you have them, and
// artifactShapes.ts draws them. No DOM or Three.js.

import type { PlayerStats } from '../playerStats';
import { randomFrom } from './landmarks';

export type ArtifactId = 'worklight_lantern' | 'night_lenses' | 'mending_cuff' | 'shrieking_coil'
  | 'balance_wheel' | 'landmark_gem' | 'water_striders' | 'hunters_veil';

export interface ArtifactDef {
  emoji: string;
  price: number;  // in pelts, from a trader whose nation neither likes nor dislikes you
  flavor: string; // how it looks, told as you find it
  use: string;    // and what it does, with its key marked (prose.ts)
  key?: string;   // what you press to use it, unless it works by itself
}

export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  worklight_lantern: {
    emoji: '🏮', price: 45, key: 'L',
    flavor: 'A dense lattice of dark red glass, warm to the touch even in the coldest wind. There is no wick, no oil, and no visible source for the light inside it, only a faint, steady thrum.',
    use: 'Press `L` to light it or put it out. Its glow lets you survey and work at night.',
  },
  night_lenses: {
    emoji: '👓', price: 75, key: '3',
    flavor: 'Two dark lenses in a wire frame. Something in the bridge ticks as you put them on, and the world goes grey, all but your own hands, which glow.',
    use: 'Press `3` to put them on or take them off. Whatever is warm shines through the dark, but the ground is hard to make out, and by day everything is too warm to tell apart.',
  },
  mending_cuff: {
    emoji: '⚙️', price: 45,
    flavor: 'A jointed metal band, open at one side. It whirs when you lift it, feels its way along your arm, and finding nothing wrong, lets go.',
    use: 'It closes round a hurt ankle or wrist by itself, which then mends in half the time.',
  },
  shrieking_coil: {
    emoji: '🌀', price: 80, key: '2',
    flavor: 'Wire, wound tight round a dull core that is heavier than it should be. To you it only hums. Birds go up from the trees when you touch the end of it.',
    use: 'Press `2` to set it off. Every animal that can hear it runs, whatever it was about to do. It then takes a day to gather itself again.',
  },
  balance_wheel: {
    emoji: '🛞', price: 60,
    flavor: 'A sealed bronze case with a heavy wheel turning inside it, and a clip that fits your belt. Tilt it, and it leans back against your hand.',
    use: 'It rides at the small of your back and pushes against you as you lean, so you can walk or run on steeper slopes and are slower to lose your footing. When its whir climbs, you’re about to slip. It’s no help with a canoe on your shoulders.',
  },
  landmark_gem: {
    emoji: '💎', price: 60, key: '4',
    flavor: 'A cut gem that fills your palm, cold and very heavy. A light wakes deep inside it, and however you turn the stone, slides from facet to facet to stay on the same side.',
    use: 'Press `4` to take it out or put it away. The light moves towards the nearest landmark that would earn you renown, whether or not it’s one you’re looking for, and beats faster the nearer you get.',
  },
  water_striders: {
    emoji: '🌊', price: 50,
    flavor: 'Two folding frames of thin, stiff metal. They clamp themselves under the soles of your boots, and their plates buzz when they touch a puddle.',
    use: 'Run out from the bank and they hold you up for a few seconds, on a lake, the sea or a moderate current. They’re no use in rapids. Stop, or go on too long, and you sink. They need a little while ashore before they’ll do it again.',
  },
  hunters_veil: {
    emoji: '🕸️', price: 70,
    flavor: 'A cloak of fine metal mesh, as light as cloth. It takes on the colours of whatever is behind it, a moment late.',
    use: 'Worn over your clothes, it hides you as long as you move slowly: animals must be twice as near to see you. At a walk it can’t keep up, and it does nothing for the noise you make.',
  },
};
export const ARTIFACT_IDS = Object.keys(ARTIFACTS) as ArtifactId[];
export const isArtifact = (id: string): id is ArtifactId => id in ARTIFACTS;

// Kept for the City, later: it's in no ruins, and no trader has one.
// "A small metallic creature, hardy and eager to work. Its carapace, harder than
// steel, is etched with what may well be a serial number in that same strange,
// unreadable script from the ruins. You quickly earn its undying loyalty."

export const RUINS_HAVE = 0.5;    // the chance that a ruins has one
export const TRADERS_HAVE = 0.75; // and that a village's trader does
export const COIL_RECHARGE = 1;   // days
export const CUFF_MENDS = 2;      // times as fast

/** Yours, for good. */
export function own(stats: PlayerStats, id: ArtifactId) {
  if (!stats.artifacts.includes(id)) stats.artifacts.push(id);
  if (id === 'worklight_lantern') stats.worklightLantern = 1;
}

function shuffled<T>(all: readonly T[], rand: () => number): T[] {
  const out = [...all];
  for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; }
  return out;
}

/** Which of these ruins has an artifact, and which, before you've found or bought any: never the same one twice. */
export function layOutArtifacts(seed: string, ruins: string[]): Map<string, ArtifactId> {
  const rand = randomFrom(`${seed}:artifacts`), lucky = ruins.filter(() => rand() < RUINS_HAVE);
  const left = shuffled(ARTIFACT_IDS, rand);
  // While there are fewer artifacts than lucky ruins, which go without is by chance, not always the last.
  return new Map(shuffled(lucky, rand).slice(0, left.length).map((id, i) => [id, left[i]]));
}

/**
 * What lies in each ruins now. `taken` are the ruins whose artifact you've had.
 * Where one would be what you've since got elsewhere, there's another in its place, if any's left.
 */
export function artifactsLeft(seed: string, ruins: string[], owned: readonly string[], taken: ReadonlySet<string>): Map<string, ArtifactId> {
  const planned = layOutArtifacts(seed, ruins), left = new Map<string, ArtifactId>(), short: string[] = [];
  for (const id of ruins) {
    const artifact = planned.get(id);
    if (!artifact || taken.has(id)) continue;
    if (owned.includes(artifact)) short.push(id); else left.set(id, artifact);
  }
  const used = new Set(left.values()), spare = shuffled(ARTIFACT_IDS, randomFrom(`${seed}:spare artifacts`)).filter(a => !owned.includes(a) && !used.has(a));
  short.forEach((id, i) => { if (spare[i]) left.set(id, spare[i]); });
  return left;
}

/** The artifact a village's trader has, if any: never one you own, and only ever one from each (`hasSold`). */
export function traderHas(seed: string, village: string, owned: readonly string[], hasSold: boolean): ArtifactId | null {
  const rand = randomFrom(`${seed}:${village}:artifact`);
  if (rand() >= TRADERS_HAVE || hasSold) return null;
  return shuffled(ARTIFACT_IDS, rand).find(a => !owned.includes(a)) ?? null;
}
