// What chiefs and hunters send you to do: a chief, to kill the leader of a pack
// of wolves that's been taking the village's animals, or to carry a bundle to
// the head of another village or a homestead, however far; a hunter, to bring
// meat or fish. Each village has one from each at most, always the same by the
// seed, and they win you only regard (reputation.ts). They ask by gesture and in
// their own tongue, and then you're told plainly what's wanted, so you never
// need the words. Which you've taken on and done is in relations.ts. No DOM or
// Three.js.

import { MILES_PER_TILE, TILES_PER_MILE } from '../playerStats';
import { COMPASS, bearingOf, pointOf } from '../ruins';
import type { HerdPlan } from './herds';
import { randomFrom } from './landmarks';
import { NATIONS, type NationId } from './peoples';
import type { Done, Someone } from './reputation';
import { roughMiles } from './route';
import type { Site } from './settlements';
import { METRES_PER_TILE, type TerrainSample } from './terrain';
import { saying } from './tongues';
import { listed, some, type Part } from './trade';

interface Spot { x: number; y: number } // tiles
export type Giver = 'chief' | 'hunter';
export type Coat = 'white' | 'black';

// A village's wolves: where they lie up by day, where the animals they've taken
// lie, to which they come at night, and the colour of the one that leads them.
export interface Wolves { kind: 'wolves'; coat: Coat; lair: Spot; bait: Spot }
export interface Carry { kind: 'carry'; to: { id: string; nation: NationId; size: Site['size'] } & Spot }
export interface Bring { kind: 'meat' | 'fish'; count: number }
export type Task = Wolves | Carry | Bring;

// One you've taken on: whose, where they are, with the days traveled when it was
// given and done, and whether they've thanked you for it since.
export interface Errand { site: string; nation: NationId; x: number; y: number; by: Giver; task: Task; given: number; done?: number; thanked?: boolean }

type Village = Pick<Site, 'id' | 'nation' | 'size' | 'x' | 'y'>;

// ── Which there are ──────────────────────────────────────────────────────────

export const WOLVES_HAVE = 0.5;                      // the share of villages troubled by wolves; the chiefs of the rest have a bundle to send
const LAIR = [1, 2];                                 // miles from the village that the pack lies up
const BAIT = [45, 70];                               // metres past the last of the houses that the carcasses lie
const TRIES = 300, FURTHER = 60;                     // how long to look for such ground, and how many metres further out the carcasses may be by the end
const RAIDERS = [4, 6];                             // wolves in the pack
export const CARRIED = { homestead: 8, village: 13 }; // miles a bundle may have to go
const TO_VILLAGE = 0.4;                              // the share that go to another village
const WANTED = { meat: [6, 12], fish: [4, 7] };      // pieces a hunter asks for
const FISH_FOR: Record<NationId, number> = { lethmari: 0.8, aurenni: 0.2, hargan: 0.2, brennoi: 0.2 }; // how often it's fish, if you've a line

const between = ([a, b]: number[], rand: () => number) => a + rand() * (b - a);
const whole = ([a, b]: number[], rand: () => number) => a + Math.floor(rand() * (b - a + 1));

/** Whether a village's chief would send you after wolves, if there's anywhere about for them (`raidOn`). */
export const isRaided = (site: Village, seed: string) => randomFrom(`errand:${seed}:${site.id}`)() < WOLVES_HAVE;

/** A pack made for the errand, as few villages have a wild one near: the wolves themselves (herds.ts), and what the chief says of them. */
export interface Raid extends Wolves { plan: HerdPlan }

/**
 * The pack that comes to a village at night, or null if there's nowhere about for one: dry, open to walk the whole way
 * from where they lie up to the carcasses, and clear of whatever `avoid` says is there.
 */
export function raidOn(site: Site, seed: string, terrain: { sample(x: number, y: number): TerrainSample }, avoid: (x: number, y: number) => boolean = () => false): Raid | null {
  const rand = randomFrom(`raid:${seed}:${site.id}`);
  const isDry = (p: Spot) => terrain.sample(p.x, p.y).wet < -0.3;
  const steep = (p: Spot) => {
    const h = terrain.sample(p.x, p.y).height, step = 1;
    return Math.hypot(terrain.sample(p.x + step, p.y).height - h, terrain.sample(p.x, p.y + step).height - h) / (step * METRES_PER_TILE);
  };
  for (let tries = 0; tries < TRIES; tries++) {
    // The harder it is to find, as among the waters where the Lethmari live, the further out and round it may be.
    const harder = tries / TRIES, way = rand() * Math.PI * 2, aside = way + (rand() - 0.5) * (0.7 + 2 * harder);
    const at = (a: number, tiles: number): Spot => ({ x: site.x + Math.sin(a) * tiles, y: site.y + Math.cos(a) * tiles });
    const lair = at(way, between(LAIR, rand) * TILES_PER_MILE), bait = at(aside, (site.reach + between(BAIT, rand) + FURTHER * harder) / METRES_PER_TILE);
    if (!isDry(lair) || !isDry(bait) || steep(lair) > 0.4 || steep(bait) > 0.35 || avoid(lair.x, lair.y) || avoid(bait.x, bait.y)) continue;
    const far = Math.hypot(lair.x - bait.x, lair.y - bait.y), steps = Math.ceil(far / 1.5);
    let isOpen = true;
    for (let i = 1; i < steps && isOpen; i++) {
      const p = { x: lair.x + (bait.x - lair.x) * i / steps, y: lair.y + (bait.y - lair.y) * i / steps };
      isOpen = isDry(p) && steep(p) < 0.6;
    }
    if (!isOpen) continue;
    const members = Array.from({ length: whole(RAIDERS, rand) }, (_, i) => {
      const a = rand() * Math.PI * 2, d = i === 0 ? 0 : 5 * Math.sqrt(rand());
      return { kind: i === 0 ? 'alpha' : 'wolf', dx: Math.cos(a) * d, dy: Math.sin(a) * d, coat: rand(), shade: rand() };
    });
    return { kind: 'wolves', coat: members[0].coat < 0.5 ? 'black' : 'white', lair, bait, plan: { id: `${RAID}${site.id}`, kind: 'wolf', ...lair, members } };
  }
  return null;
}
const RAID = 'raid:'; // in the ids of their packs, before the village's
/** The village that a pack troubles, if it's one of these. */
export const raidedBy = (pack: string) => pack.startsWith(RAID) ? pack.slice(RAID.length) : null;

/** Where a chief would have you take a bundle, of the villages and homesteads within CARRIED of theirs. */
export function bundleTo(site: Village, seed: string, others: readonly Village[]): Carry | null {
  const rand = randomFrom(`bundle:${seed}:${site.id}`), roll = rand();
  const reached = (size: Site['size']) => others.filter(o => o.size === size && o.id !== site.id && Math.hypot(o.x - site.x, o.y - site.y) * MILES_PER_TILE <= CARRIED[size])
    .sort((a, b) => a.id < b.id ? -1 : 1);
  const villages = reached('village'), homesteads = reached('homestead');
  const from = roll < TO_VILLAGE ? (villages.length ? villages : homesteads) : homesteads.length ? homesteads : villages;
  if (!from.length) return null;
  const { id, nation, size, x, y } = from[Math.floor(rand() * from.length)];
  return { kind: 'carry', to: { id, nation, size, x, y } };
}

/** What a village's hunter wants: fish only if you've something to catch them with. */
export function wanted(site: Village, seed: string, canFish: boolean): Bring {
  const rand = randomFrom(`hunter:${seed}:${site.id}`), kind = rand() < FISH_FOR[site.nation] && canFish ? 'fish' : 'meat';
  return { kind, count: whole(WANTED[kind], rand) };
}

// What will do for each, in the order it's taken from your pack.
const WILL_DO = { meat: ['meat', 'cooked', 'smoked'], fish: ['fish', 'cookedFish', 'smokedFish'] } as const;

/** What you'd hand over from what you can spare, or null if you haven't enough yet. */
export function handedOver({ kind, count }: Bring, spare: (item: Part['item']) => number): Part[] | null {
  const parts: Part[] = [];
  let left = count;
  for (const item of WILL_DO[kind]) {
    const n = Math.min(left, spare(item));
    if (n > 0) parts.push({ item, count: n });
    left -= n;
  }
  return left > 0 ? null : parts;
}

// ── What they win you ────────────────────────────────────────────────────────

export const REWARD = { wolves: 0.2, meat: 0.1, fish: 0.1, carry: 0.05, eachMile: 0.015 };
export const OTHERS = 0.5; // what a bundle wins with those you take it to, if they're of another nation, of what it wins with those who sent it

/** The regard an errand wins with the nation that sent you, by how far you've been sent. */
export function rewardFor({ task, x, y }: Pick<Errand, 'task' | 'x' | 'y'>): number {
  return REWARD[task.kind] + (task.kind === 'carry' ? REWARD.eachMile * Math.hypot(task.to.x - x, task.to.y - y) * MILES_PER_TILE : 0);
}

// ── In the journal and on the map ────────────────────────────────────────────

const FORGOTTEN = 10 * TILES_PER_MILE; // how far from a village its wolves, or its hunter's wants, leave your journal
const a = (name: string) => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
const wayFrom = (from: Spot, to: Spot) => COMPASS[pointOf(bearingOf(to.x - from.x, to.y - from.y))];
const whose = ({ nation, size }: { nation: NationId; size: Site['size'] }) => `the ${size === 'village' ? 'chief' : 'elder'} of ${a(NATIONS[nation].name)} ${size}`;
const number = (n: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? `${n}`;
const pieces = ({ kind, count }: Bring) => kind === 'fish' ? `${number(count)} fish` : `${number(count)} pieces of meat`;
const willDo = 'Raw, cooked or smoked will do.';
const wolvesAre = ({ lair, bait }: Wolves, village: Spot) =>
  `The wolves come at night to the carcasses ${wayFrom(village, bait)} of the village. By day they lie up about ${roughMiles(village, lair)} miles ${wayFrom(village, lair)}.`;

/** Whether one shows in the journal, with you at `you`. A bundle stays till it's delivered, and what's done stays for good. */
export const isListed = (e: Errand, you: Spot) => e.done !== undefined || e.task.kind === 'carry' || Math.hypot(e.x - you.x, e.y - you.y) < FORGOTTEN;

export function entry({ task, nation, x, y }: Errand): { title: string; detail: string } {
  const from = NATIONS[nation].name;
  switch (task.kind) {
    case 'wolves': return { title: `Kill the ${task.coat} wolf that raids ${a(from)} village`, detail: wolvesAre(task, { x, y }) };
    case 'carry': return { title: `Take a bundle to ${whose(task.to)}`, detail: `About ${roughMiles({ x, y }, task.to)} miles ${wayFrom({ x, y }, task.to)} of the ${from} village where you were given it.` };
    default: return { title: `Bring ${pieces(task)} to the hunter of ${a(from)} village`, detail: willDo };
  }
}

/** About where a bundle's to go, tiles: only as well as you've been told, by the point of the compass and to the nearest two miles. */
export function aboutWhere({ x, y }: Spot, to: Spot): Spot {
  const heading = pointOf(bearingOf(to.x - x, to.y - y)) * 2 * Math.PI / COMPASS.length, far = roughMiles({ x, y }, to) * TILES_PER_MILE;
  return { x: x + Math.sin(heading) * far, y: y - Math.cos(heading) * far };
}

// ── What's said ──────────────────────────────────────────────────────────────

const words = (p: Someone) => p.woman ? { He: 'She', he: 'she', his: 'her', him: 'her' } : { He: 'He', he: 'he', his: 'his', him: 'him' };
const pick = <T>(list: readonly T[], rand: () => number) => list[Math.floor(rand() * list.length)];
const says = (p: Someone, lines: string[], rand: () => number) => saying(p.nation, lines, p.fluency ?? 0, rand);

// What the wolves take from each nation, and lie dead outside the village. (The Lethmari keep only ducks at home, and their goats ashore.)
export const STOCK: Record<NationId, { kind: string; one: string; many: string }> = {
  aurenni: { kind: 'goat', one: 'goat', many: 'goats' }, hargan: { kind: 'horse', one: 'horse', many: 'horses' },
  lethmari: { kind: 'goat', one: 'goat', many: 'goats' }, brennoi: { kind: 'doe', one: 'deer', many: 'deer' },
};

/** They ask it of you: what they do and say, then plainly what's wanted. */
export function asked(p: Someone, task: Task, village: Spot, rand: () => number): Done {
  const { He, his, him } = words(p), again = `Click ${him} again to accept.`;
  switch (task.kind) {
    case 'wolves': {
      const { one, many } = STOCK[p.nation], said = says(p, [
        `Wolves come in the night. They take our ${many}. Will you kill the one that leads them?`,
        `Every night the wolves come, and every morning another ${one} is gone. You have a fire stick. Help us.`,
        `They are not afraid of us, those wolves. They may be afraid of you.`,
      ], rand);
      return { lines: [pick([
        `${He} points out past the last of the houses, bares ${his} teeth like a dog, and draws a finger across ${his} throat: “${said}”`,
        `${He} looks at your rifle, then away past the last of the houses, and gives a low howl. Those nearby stop smiling: “${said}”`,
      ], rand), `${He} is asking you to kill a wolf that has been attacking the village. ${again}`] };
    }
    case 'carry': {
      const way = wayFrom(village, task.to), said = says(p, [
        `This must go ${way}, to ${whose(task.to)}. My people cannot leave now. You walk far. Will you take it?`,
        `You are going on, stranger. Take this ${way} for me.`,
        `It is not heavy. ${whose(task.to).replace(/^t/, 'T')} is waiting for it.`,
      ], rand);
      return { lines: [pick([
        `${He} holds up a bundle wrapped in hide and tied with cord, taps your boots, and points ${way}: “${said}”`,
        `${He} has a bundle brought out, weighs it in ${his} hands, and looks from you to the country ${way} of here: “${said}”`,
      ], rand), `${He} is asking you to take a bundle to ${whose(task.to)}, about ${roughMiles(village, task.to)} miles ${way}. ${again}`] };
    }
    default: {
      const said = says(p, task.kind === 'fish' ? [`The nets come up empty. Bring us ${pieces(task)}, if you can catch them.`, `You have a line. Bring us ${pieces(task)}.`]
        : [`There are many of us, and the game is far off. Bring us ${pieces(task)}.`, `You shoot well, they say. Bring me ${pieces(task)}, and the village will eat.`], rand);
      return { lines: [pick(task.kind === 'fish' ? [
        `${He} looks at the winder of line on your pack, draws a wriggling fish in the air, and holds up ${his} fingers to count: “${said}”`,
      ] : [
        `${He} slaps the bare poles of the drying rack, looks at your rifle, and holds up ${his} fingers to count: “${said}”`,
        `${He} mimes raising a rifle, then eating, and sweeps a hand round at the houses: “${said}”`,
      ], rand), `${He} is asking you to bring ${pieces(task)} for the village. ${again}`] };
    }
  }
}

/** What's wanted, plainly: as you take it on, and again whenever you ask. */
export function told(p: Someone, task: Task, village: Spot): string {
  const { him } = words(p);
  switch (task.kind) {
    case 'wolves': return `${wolvesAre(task, village)} Kill the big ${task.coat} one that leads them, and the rest won’t come back.`;
    case 'carry': return `Take it to ${whose(task.to)}, about ${roughMiles(village, task.to)} miles ${wayFrom(village, task.to)} of here. It’s marked on your map.`;
    default: return `Bring ${him} ${pieces(task)}. ${willDo}`;
  }
}

/** You've said you'll do it. */
export function accepted(p: Someone, task: Task, village: Spot, rand: () => number): Done {
  const { He, his, he } = words(p);
  let line: string;
  if (task.kind === 'wolves') {
    const baits = wayFrom(village, task.bait), lair = wayFrom(village, task.lair), what = task.coat === 'white' ? 'a pinch of white wool' : 'a lump of charcoal';
    line = `${He} points ${baits}, lays ${his} cheek on ${his} folded hands, and howls under ${his} breath. Then ${he} points ${lair === baits ? 'further off the same way' : lair}, holds a hand high off the ground, and shows you ${what}: “${
      says(p, [`At night they come. The big ${task.coat} one leads them. Kill that one, and the others will go.`, `Look for the ${task.coat} one. It is bigger than the rest. Without it they are only dogs.`], rand)}”`;
  } else if (task.kind === 'carry') {
    line = `${He} puts the bundle in your hands, and closes your fingers round the cord: “${says(p, ['Keep it dry, and do not open it.', 'They will know who it is from. Walk well.', 'Good. Go safely.'], rand)}”`;
  } else line = `${He} grins and claps you on the shoulder: “${says(p, ['Good. We will keep the fire hot.', 'Good hunting, stranger.', 'Do not be long. We are hungry.'], rand)}”`;
  return { lines: [line, told(p, task, village)] };
}

/** You ask again, before it's done. */
export function reminded(p: Someone, task: Task, village: Spot, rand: () => number): Done {
  const { He, his } = words(p);
  const said = says(p, task.kind === 'wolves' ? ['They came again in the night.', 'It is still out there.'] : task.kind === 'carry' ? ['You still have it? They are waiting.', 'It will not walk there by itself.'] : ['Not enough yet.', 'We are still hungry, stranger.'], rand);
  return { lines: [pick([`${He} raises ${his} eyebrows at you: “${said}”`, `${He} looks past you, then back, and waits: “${said}”`], rand), told(p, task, village)] };
}

/** The leader's dead, and they've heard. */
export function thankedForWolves(p: Someone, coat: Coat, rand: () => number): Done {
  const { He, his } = words(p), { many } = STOCK[p.nation];
  return { lines: [pick([
    `${He} takes you by both arms, throws back ${his} head and howls, and everyone nearby laughs: “{say}”`,
    `${He} lays ${his} hand flat on your chest, and then on ${his} own: “{say}”`,
  ], rand).replace('{say}', () => says(p, [`The ${coat} one is dead. Now we will sleep at night, and so will our ${many}.`, `The wolves are gone. You did this. We will not forget it.`], rand))] };
}

/** You bring what the hunter wanted. */
export function brought(p: Someone, give: Part[], rand: () => number): Done {
  const { He, his } = words(p);
  return { lines: [`You hand over ${listed(give.map(g => some(g.item, g.count)))}. ${He} weighs the first of it in ${his} hands, and shouts something over ${his} shoulder that brings people running: “${
    says(p, ['Tonight we eat well.', 'You keep your word, stranger. Good.', 'Look at this. Come and look at this.'], rand)}”`] };
}

/** You hand over a bundle, from `sender`'s village. */
export function delivered(p: Someone, sender: NationId, rand: () => number): Done {
  const { He, his, he } = words(p), theirs = sender === p.nation;
  return { lines: [`You hand over the bundle. ${He} turns it over, finds the knot ${he} was looking for, and ${pick(['smiles', 'laughs out loud', 'lets out a long breath'], rand)}: “${
    says(p, theirs ? ['From my cousin. I thought it would never come.', 'You carried this all that way? Sit, sit.', 'So they are well. That is good to know.']
      : [`From the ${NATIONS[sender].name}. So they remember what they owe us.`, 'You carried this all that way, for them? Sit, sit.', 'So they are well. That is good to know.'], rand)}” ${He} tucks it carefully under ${his} arm.`] };
}

/** Once you're Honoured by a nation, one of its chiefs gives you something the ancients made. `called` is what it is. */
export function honoured(p: Someone, called: string, rand: () => number): Done {
  const { He, his, he } = words(p), name = NATIONS[p.nation].name;
  return { lines: [
    `${He} stands, and everyone about falls quiet. Someone brings ${his} own blanket, with something folded inside it, and ${he} puts it in your hands: “${
      says(p, ['You are one of us now. This was my mother’s, and her mother’s. Now it is yours.', 'We do not give this to strangers. You are no stranger.'], rand)}”`,
    `The ${name} have given you the ${called}.`,
  ] };
}
