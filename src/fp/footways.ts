// Finds ways on foot from anywhere to anywhere in a village, round whatever's
// been set down in it (no Three.js). For going home to bed, which people do
// from wherever they happen to be; the ways they walk all day are laid out with
// the village (villagePlan.ts). A search is a generator, to be run a little at a time.

export interface Foot { x: number; z: number; y: number }
// What's underfoot at a spot, or null where nobody can stand: `raised` if it's up on something, such as a seat.
export type Underfoot = (x: number, z: number) => { y: number; raised: boolean } | null;

const STEP = 0.5;     // metres between spots tried
const SIZE = 512;     // of them each way
const RISE = 0.7;     // metres, the most to step up or down
const OVER = 5;       // how much farther it seems to go over something than round it
const NEARBY = 3;     // metres within which someone on a seat, or against a wall, can get clear of it
const EACH = 40;      // spots looked at between yields

export class Footways {
  private seen = new Map<number, ReturnType<Underfoot>>();
  constructor(private readonly under: Underfoot) {}

  private x = (i: number) => (i % SIZE - SIZE / 2) * STEP;
  private z = (i: number) => (Math.floor(i / SIZE) - SIZE / 2) * STEP;
  private cell(i: number) {
    let c = this.seen.get(i);
    if (c === undefined) this.seen.set(i, c = this.under(this.x(i), this.z(i)));
    return c;
  }

  // The open spot nearest (x, z).
  private open(x: number, z: number): number | null {
    const ci = Math.round(x / STEP) + SIZE / 2, ck = Math.round(z / STEP) + SIZE / 2, n = Math.ceil(NEARBY / STEP);
    let best: number | null = null, bestD = NEARBY;
    for (let k = -n; k <= n; k++) for (let j = -n; j <= n; j++) {
      if (ci + j < 1 || ci + j > SIZE - 2 || ck + k < 1 || ck + k > SIZE - 2) continue;
      const i = (ck + k) * SIZE + ci + j, d = Math.hypot(this.x(i) - x, this.z(i) - z);
      if (d >= bestD) continue;
      const c = this.cell(i);
      if (c && !c.raised) { best = i; bestD = d; }
    }
    return best;
  }

  // The way from one spot to another, without the first and with the last, or null if there's none.
  *find(from: { x: number; z: number }, to: Foot): Generator<undefined, Foot[] | null> {
    const start = this.open(from.x, from.z), end = this.open(to.x, to.z);
    yield;
    if (start === null || end === null) return null;
    const cost = new Map([[start, 0]]), back = new Map<number, number>(), done = new Set<number>(), heap = new Heap();
    const left = (i: number) => Math.hypot(this.x(i) - this.x(end), this.z(i) - this.z(end));
    heap.push(start, left(start));
    let looked = 0;
    for (let i = heap.pop(); i !== undefined && i !== end; i = heap.pop()) {
      if (done.has(i)) continue;
      done.add(i);
      if (++looked % EACH === 0) yield;
      const here = this.cell(i)!, col = i % SIZE, row = Math.floor(i / SIZE);
      if (col < 1 || col > SIZE - 2 || row < 1 || row > SIZE - 2) continue;
      for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) {
        const n = i + dk * SIZE + dj, c = n === i || done.has(n) ? null : this.cell(n);
        if (!c || Math.abs(c.y - here.y) > RISE || (dj && dk && !(this.cell(i + dj) && this.cell(i + dk * SIZE)))) continue;
        const total = cost.get(i)! + STEP * Math.hypot(dj, dk) * (c.raised ? OVER : 1);
        if (total < (cost.get(n) ?? Infinity)) { cost.set(n, total); back.set(n, i); heap.push(n, total + left(n)); }
      }
    }
    if (start !== end && !back.has(end)) return null;
    const cells = [end];
    while (cells[0] !== start) cells.unshift(back.get(cells[0])!);
    const path: Foot[] = cells.map(i => ({ x: this.x(i), z: this.z(i), y: this.cell(i)!.y }));
    // Cuts out the grid's little steps wherever the straight way is as good.
    const way = [path[0]];
    for (let at = 0; at < path.length - 1;) {
      let next = at + 1;
      for (let skip = 2; at + skip < path.length; skip *= 2) {
        yield;
        if (!this.straight(path[at], path[at + skip])) break;
        next = at + skip;
      }
      way.push(path[at = next]);
    }
    return [...way, to];
  }

  private straight(a: Foot, b: Foot): boolean {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    let y = a.y;
    for (let i = 1; i <= n; i++) {
      const c = this.under(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n);
      if (!c || c.raised || Math.abs(c.y - y) > RISE) return false;
      y = c.y;
    }
    return true;
  }
}

class Heap {
  private all: { i: number; cost: number }[] = [];
  push(i: number, cost: number) {
    const { all } = this;
    let at = all.push({ i, cost }) - 1;
    for (let up = (at - 1) >> 1; at > 0 && all[up].cost > all[at].cost; at = up, up = (at - 1) >> 1) [all[up], all[at]] = [all[at], all[up]];
  }
  pop(): number | undefined {
    const { all } = this, top = all[0]?.i, last = all.pop();
    if (!all.length || !last) return top;
    all[0] = last;
    for (let at = 0; ;) {
      let least = at;
      for (const k of [at * 2 + 1, at * 2 + 2]) if (k < all.length && all[k].cost < all[least].cost) least = k;
      if (least === at) return top;
      [all[least], all[at]] = [all[at], all[least]]; at = least;
    }
  }
}
