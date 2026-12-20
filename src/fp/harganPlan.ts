// How one Hargan village is laid out, worked out from its seed, with nothing
// drawn. Every village has a chief's hall at the head of a riding way, the
// common fire before it, the horn and the old army's standard either side of
// that, a cart for each family, a horse line, a trader, a hunter, and riders
// going round outside it all. What changes is how the carts are drawn up, how
// many there are, what marks the way in, what the horn is kept on, which trades
// are followed and what's nearby. Paths are trodden last, as in brennoiPlan.ts.
// Metres, the way in from about +z.

import type { Variation } from './humbleHomes';
import { randomFrom } from './landmarks';
import { turn } from './solids';
import { Ways, far, front, towards, within, type At, type Spot } from './villagePlan';
import { fromPath } from './village';

const LAYOUTS = ['ranks', 'files', 'ring'] as const, WAYS = ['standards', 'arch', 'cairns'] as const, STANDS = ['trestle', 'tripod', 'cart'] as const;
export type Trade = keyof typeof TRADES;
// `alone` is how far the smoke keeps them from any house.
export const TRADES = {
  school: { r: 9.3, walk: 8.7 }, felt: { r: 3.8, walk: 3.3 }, dyer: { r: 5.2, walk: 4.8 }, wright: { r: 4.8, walk: 4.4 }, saddler: { r: 3.3, walk: 2.9 }, smith: { r: 3.3, walk: 2.9, alone: 3 },
} satisfies Record<string, { r: number; walk: number; alone?: number }>;

export interface Cart extends Spot { plan: Variation; sitter: boolean }
export interface Standard extends Spot { hue: number; h: number } // which colours, and how tall
export interface HarganPlan {
  layout: typeof LAYOUTS[number]; way: typeof WAYS[number]; stand: typeof STANDS[number];
  chief: Spot; back: Spot;  // the hall, and its shafts behind it
  fire: Spot; horn: Spot; rag: Spot; line: Spot; rack: Spot; blanket: Spot;
  carts: Cart[]; standards: Standard[]; trades: (Spot & { kind: Trade })[];
  gate: Spot; posts: Spot[];  // the middle of the way in, facing out, and what stands either side
  paths: At[][];              // the first is the way in from outside
  rounds: At[][];             // where people going about go, from end to end
  circuit: At[];              // where riders go round, outside everything
  edge: (angle: number) => number; // how far out the circuit is, at an angle from +z
  herd: (At & { facing: number; size: number })[]; birches: (At & { size: number })[];
  statue: Spot | null;        // one of the empire's, pulled down long ago, that they've camped by
}

export const CART_AT = 1;       // how far a cart is drawn to -x of its spot's middle, as its awning makes it lopsided
export const BACK_AT = -7.8;    // where the hall's shafts are, from its middle
export const FIRE_RING = 4.6;   // where the paths end, clear of the seats
export const GATE_HALF = 2.7;   // from the middle of the way in to what stands either side
const STAND_ROOM = { trestle: { r: 3, walk: 2.5 }, tripod: { r: 3, walk: 2.5 }, cart: { r: 3.4, walk: 3 } };
const HALL = { r: 6.8, walk: 6.3 }, HALL_BACK = { r: 2.6, walk: 2 }, CART = { r: 6.2, walk: 5.7 }, FIRE = { r: 5.6, walk: 4.2 };
const STANDARD = { r: 1, walk: 0.6 }, POST = { r: 1.3, walk: 1 }, LINE = { r: 7, walk: 6.5 };
const WIDEST = 52, RIDE = 3.2; // metres: how far anything may be from the middle, and the riders from anything
const FELTS = [['#b9ae95', '#aca188', '#c4baa2', '#a0957c'], ['#8f7a60', '#846f56', '#9a866c', '#77634c'], ['#8b8c88', '#7f807c', '#989993', '#73746f']];
const DYES = ['#8e3b2c', '#3c5878', '#c08a3a', '#6d2f3c', '#4d6b62'], PALES = ['#e2d7bd', '#d9c9a0', '#d8cdb4'];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const everything = (p: Pick<HarganPlan, 'chief' | 'back' | 'fire' | 'horn' | 'rag' | 'line' | 'rack' | 'blanket' | 'carts' | 'standards' | 'trades' | 'posts'>): Spot[] =>
  [p.chief, p.back, p.fire, p.horn, p.rag, p.line, p.rack, p.blanket, ...p.carts, ...p.standards, ...p.trades, ...p.posts];

export function planHargan(seed: string): HarganPlan {
  const rand = randomFrom(`hargan plan ${seed}`), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)];
  // What sort of village it is, settled first, so that the sorts harder to fit aren't rarer.
  const sort: Sort = { layout: pick(LAYOUTS), way: pick(WAYS), stand: pick(STANDS), count: 4 + Math.floor(rand() * 7) };
  const snags: Record<string, number> = {};
  for (let i = 0; i < 400; i++) {
    const plan = attempt(rand, sort);
    if (typeof plan !== 'string') return plan;
    snags[plan] = (snags[plan] ?? 0) + 1;
  }
  throw new Error(`No Hargan village fits for seed ${seed}: ${JSON.stringify({ ...sort, snags })}`);
}

interface Sort extends Pick<HarganPlan, 'layout' | 'way' | 'stand'> { count: number } // count is of carts

// One go at it, or what wouldn't fit.
function attempt(rand: () => number, { layout, way, stand, count }: Sort): HarganPlan | string {
  const some = (a: number, b: number) => a + rand() * (b - a), pick = <T>(from: readonly T[]) => from[Math.floor(rand() * from.length)], chance = (p: number) => rand() < p;
  const shuffled = <T>(from: readonly T[]) => from.map(v => [rand(), v] as const).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const spot = (at: At, facing: number, { r, walk }: { r: number; walk: number }): Spot => ({ ...at, facing, mirror: chance(0.5), r, walk });
  const placed: Spot[] = [];
  const fits = (s: Spot) => placed.every(o => far(s, o) >= s.r + o.r);
  const keep = <T extends Spot>(s: T): T => { placed.push(s); return s; };
  const find = (propose: () => Spot, good: (s: Spot) => boolean = () => true, goes = 120) => {
    for (let i = 0; i < goes; i++) { const s = propose(); if (fits(s) && good(s)) return keep(s); }
    return null;
  };

  // The fire in the middle of things, the riding way out from it along +z, and nothing else on it.
  const left = Math.ceil(count / 2), ring = Math.max(17, CART.r * 2.05 * left / (Math.PI - 1.05)) + some(0, 1.5);
  const fire = keep({ x: 0, z: 0, facing: 0, mirror: false, ...FIRE });
  const offWay = (s: Spot) => fromPath(s.x, s.z, [fire, { x: 0, z: 300 }]) > s.r + 1.5;

  // The hall at the head of it, and between the two the horn and the old standard.
  const chief = keep({ ...spot({ x: some(-0.6, 0.6), z: layout === 'ring' ? -ring - some(0.5, 2) : -some(17.5, 19) }, 0, HALL), mirror: false });
  chief.facing = towards(chief, fire) + some(-0.06, 0.06);
  const back = keep({ ...spot(within(chief, 0, BACK_AT), chief.facing, HALL_BACK), mirror: false });
  const side = chance(0.5) ? 1 : -1;
  const horn = { ...spot(within(chief, side * 5.8, 9.6), chief.facing, STAND_ROOM[stand]), mirror: side < 0 }; // the keeper on the side nearer the way
  const rag = { ...spot(within(chief, -side * 5.8, 9), chief.facing, { r: 1.4, walk: 0.9 }), mirror: side > 0 }; // flying outwards
  if (!fits(horn) || !fits(rag)) return 'head';
  keep(horn); keep(rag);

  // The carts: broadside to the way in two ranks, nose to tail in two files towards the hall, or in a ring round the fire.
  const carts: Cart[] = [];
  const draw = (propose: () => Spot) => {
    const s = find(propose, offWay, 30);
    if (s) carts.push(Object.assign(s, { plan: { seed: String(Math.floor(rand() * 1e6)), felt: pick(FELTS), cloth: [pick(DYES), pick(PALES), pick(DYES)], awning: chance(0.7) }, sitter: chance(0.4) }));
  };
  const sides = [[1, left], [-1, count - left]] as const;
  if (layout === 'ranks') {
    const rank = some(13, 14.5), step = some(12.6, 14), z0 = some(0, 3), stagger = chance(0.5) ? some(0, step / 2) : 0;
    for (const [s, n] of sides) for (let k = 0; k < n; k++) draw(() => spot({ x: s * (rank + some(-0.6, 0.6)), z: z0 + k * step + (s < 0 ? stagger : 0) + some(-0.8, 0.8) }, -s * Math.PI / 2 + some(-0.12, 0.12), CART));
  } else if (layout === 'files') {
    const apart = some(10.5, 11.5), step = some(12.6, 13.4), z0 = some(4.5, 7);
    for (const [s, n] of sides) for (let k = 0; k < n; k++) draw(() => ({ ...spot({ x: s * (apart + some(-0.5, 0.5)), z: z0 + k * step + some(-0.6, 0.6) }, Math.PI + some(-0.08, 0.08), CART), mirror: s < 0 })); // awnings to the way
  } else {
    for (const [s, n] of sides) for (let k = 0; k < n; k++) {
      const a = s * (0.5 + (k + 0.5) / n * (Math.PI - 1.05));
      draw(() => { const aa = a + some(-0.05, 0.05), out = ring + some(-0.8, 0.8), at = { x: Math.sin(aa) * out, z: Math.cos(aa) * out }; return spot(at, towards(at, fire) + some(-0.15, 0.15), CART); });
    }
  }
  if (carts.length < Math.max(4, count - 1)) return 'carts';

  // The way in, past the last of the carts, and standards up the way to it.
  const mouth = layout === 'ring' ? ring + some(4, 6.5) : Math.max(...carts.map(c => c.z + c.r * 0.6)) + some(2, 5);
  const gate: Spot = { x: 0, z: mouth, facing: 0, mirror: chance(0.5), r: 0, walk: 0 };
  const posts = [1, -1].map(s => ({ ...spot({ x: s * GATE_HALF, z: mouth }, 0, POST), mirror: false }));
  if (!posts.every(fits)) return 'gate';
  posts.forEach(keep);
  const standards: Standard[] = [], pairs = 1 + Math.floor(rand() * 3), hue = Math.floor(rand() * 3);
  for (let z = mouth - some(4, 7); z > 6.5 && standards.length < pairs * 2; z -= some(6, 10)) {
    const x = some(4.6, 5.6), h = some(7.4, 9), pair = [1, -1].map(s => ({ ...spot({ x: s * x, z }, 0, STANDARD), mirror: s < 0, hue: (hue + standards.length / 2) % 3, h }));
    if (pair.every(fits)) standards.push(...pair.map(keep));
  }

  // The trader sits by the way, where you'd pass coming in, inside or just outside.
  const inside = { x: 0, z: mouth - 4 };
  const blanket = find(() => { const at = { x: (chance(0.5) ? 1 : -1) * some(3.9, 5.5), z: some(FIRE_RING + 4, mouth + 6) }; return spot(at, towards(at, { x: 0, z: mouth + 10 }) + some(-0.3, 0.3), { r: 3, walk: 2.8 }); },
    s => far(s, inside) > 3.5);
  if (!blanket) return 'blanket';

  // Then the horse line, the trades and the hunter, wherever there's room near the carts.
  const homes = [chief, ...carts], trades: HarganPlan['trades'] = [];
  const middle = { x: homes.reduce((t, h) => t + h.x, 0) / homes.length, z: homes.reduce((t, h) => t + h.z, 0) / homes.length };
  const beside = (s: Spot) => Math.min(...homes.map(h => far(s, h) - s.r - h.r)), anywhere = (room: { r: number; walk: number }, reach = 44) => () => {
    const a = some(0, 6.28), out = Math.sqrt(rand()) * reach, at = { x: middle.x + Math.sin(a) * out, z: middle.z + Math.cos(a) * out };
    return spot(at, towards(at, fire) + some(-0.4, 0.4), room);
  };
  const line = find(anywhere(LINE), s => offWay(s) && beside(s) < 8);
  if (!line) return 'line';
  const wanted = Math.min(5, 2 + Math.floor(rand() * (count - 1) / 1.8));
  for (const kind of shuffled(Object.keys(TRADES) as Trade[])) {
    if (trades.length >= wanted) break;
    const room: { r: number; walk: number; alone?: number } = TRADES[kind], s = find(anywhere(room), s => { const gap = beside(s); return offWay(s) && gap > (room.alone ?? 0) && gap < 9; });
    if (s) trades.push(Object.assign(s, { kind }));
  }
  const rack = find(anywhere({ r: 3.6, walk: 3 }), s => offWay(s) && beside(s) < 4);
  if (trades.length < 2 || !rack) return 'trades';

  // The middle of it all goes to the origin, and the whole is turned so that the way in isn't always from the same side.
  const before = { chief, back, fire, horn, rag, line, rack, blanket, carts, standards, trades, posts }, things = everything(before), all = [...things, gate];
  const mid = (key: 'x' | 'z') => (Math.max(...all.map(s => s[key] + s.r)) + Math.min(...all.map(s => s[key] - s.r))) / 2, [mx, mz] = [mid('x'), mid('z')];
  for (const s of all) { s.x -= mx; s.z -= mz; }
  if (all.some(s => Math.hypot(s.x, s.z) + s.r > WIDEST)) return 'too wide';
  const aim = some(-0.5, 0.5);
  for (const s of all) { [s.x, s.z] = turn(s.x, s.z, aim); s.facing += aim; }

  // Riders go round outside everything, a little further out than anyone walks.
  const N = 72, support = Array.from({ length: N }, (_, k) => { const sa = Math.sin(k / N * Math.PI * 2), ca = Math.cos(k / N * Math.PI * 2); return Math.max(...things.map(s => s.x * sa + s.z * ca + s.walk + RIDE)); });
  const edge = (a: number) => { const t = (a / (Math.PI * 2) % 1 + 1) % 1 * N, i = Math.floor(t), f = t - i; return support[i % N] * (1 - f) + support[(i + 1) % N] * f; };
  const circuit = Array.from({ length: 48 }, (_, k) => { const a = k / 48 * Math.PI * 2; return { x: Math.sin(a) * edge(a), z: Math.cos(a) * edge(a) }; });

  // Ways trodden from everything to the fire, the riding way first, and between some of the rest.
  const ways = new Ways(things, edge, rand() * 100, RIDE), start = within(gate, 0, -4);
  const hub = (from: At) => ways.find(from, p => Math.abs(far(p, fire) - FIRE_RING - 0.3) < 0.5);
  ways.tread([start, { x: fire.x + (start.x - fire.x) / far(start, fire) * FIRE_RING, z: fire.z + (start.z - fire.z) / far(start, fire) * FIRE_RING }]);
  const paths: At[][] = [];
  for (const from of [start, front(chief), ...carts.map(front), ...trades.map(front), front(horn), front(line), front(rack), front(blanket)]) {
    const path = hub(from);
    if (!path) return `path ${paths.length}`;
    paths.push(path);
  }
  paths[0].unshift(within(gate, some(-14, 14), 46), within(gate, some(-3, 3), 22), within(gate, 0, 6), within(gate, 0, 0));
  const rounds: At[][] = [], doors = shuffled(carts), calls = shuffled([...trades, rack, blanket, line, horn, ...carts]);
  for (let i = 0; i < 4; i++) {
    const home = doors[i % doors.length], to = calls.find(c => c !== home && !rounds.some(r => far(r[r.length - 1], front(c)) < 1) && far(c, home) > 14);
    const path = to && ways.find(front(home), p => far(p, front(to)) < 0.7 && far(p, to) > to.walk + 0.2);
    if (path) { rounds.push(path); paths.push(path); }
  }
  if (rounds.length < 2) return 'rounds';

  // Beyond the riders: mares and foals loose, a few birches, and perhaps a statue, none of them in the way in.
  const out = (a: number, d: number): At => ({ x: Math.sin(a) * (edge(a) + d), z: Math.cos(a) * (edge(a) + d) });
  const loose = aim + (chance(0.5) ? 1 : -1) * some(1.3, 2.6), grazing = out(loose, some(7, 10)), herd: HarganPlan['herd'] = [];
  for (let i = 0; i < 80 && herd.length < 3 + Math.floor(count / 3); i++) {
    const p = { x: grazing.x + some(-4.5, 4.5), z: grazing.z + some(-4.5, 4.5) };
    if (herd.every(h => far(h, p) > 2.4)) herd.push({ ...p, facing: some(0, 6.28), size: herd.length > 1 && chance(0.4) ? some(0.56, 0.66) : 1 });
  }
  let statue: Spot | null = null;
  const by = aim + (chance(0.5) ? 1 : -1) * some(1.4, 2.8);
  if (chance(0.5) && Math.abs(wrap(by - loose)) > 1.1) statue = { ...out(by, 11), facing: by - Math.PI / 2, mirror: false, r: 15, walk: 14 }; // lying along the circuit, its near side towards it
  const birches: HarganPlan['birches'] = [], copse = 2 + Math.floor(rand() * 4);
  for (let i = 0; i < 80 && birches.length < copse; i++) {
    const a = some(0, 6.28), p = out(a, some(4, 14));
    if (Math.abs(wrap(a - aim)) > 0.7 && (!statue || far(p, statue) > 17) && far(p, grazing) > 9 && birches.every(b => far(b, p) > 3)) birches.push({ ...p, size: some(0.85, 1.25) });
  }

  return { layout, way, stand, ...before, gate, paths, rounds, circuit, edge, herd, birches, statue };
}
