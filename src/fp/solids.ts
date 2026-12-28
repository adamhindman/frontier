// Things you can stand on and bump into: lists of upright blocks in world metres.

const STEP_UP = 0.65;     // tallest ledge you can walk up
const HEADROOM = 1.8;
const BODY_RADIUS = 0.3;
const CLIMB = 1.2;       // metres above the water, or the ground you're on, you can haul yourself up
const CLIMB_REACH = 0.9;  // metres ahead of you, out of water
const MANTLE_REACH = 0.6; // and on foot, when you're up against it

export interface Block {
  x: number; z: number;   // centre
  rot: number;            // about the vertical axis
  w: number; d: number;   // footprint
  y0: number; y1: number; // bottom and top
  round?: boolean;        // a column, w across
  tint?: string;          // drawn in this colour rather than as bare stone
  top?: 'ridge' | 'point'; // drawn narrowing to a ridge along its width, like a gabled roof, or to a point
}

/** Ground of its own, such as a mesa: how high it is at a spot in world metres, or null beyond it. You walk up it where it isn't too steep. */
export interface Hill { x: number; z: number; radius: number; top: (x: number, z: number) => number | null }

interface Spot { x: number; y: number; z: number }
interface Entry { blocks: Block[]; footholds: Block[]; hill?: Hill; x: number; z: number; radius: number }
const ROUND = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)] as const);

// Local offset to world, matching THREE's rotateY.
export const turn = (x: number, z: number, rot: number) =>
  [x * Math.cos(rot) + z * Math.sin(rot), -x * Math.sin(rot) + z * Math.cos(rot)] as const;

// Whether a point is over a block, grown by margin.
function over(b: Block, x: number, z: number, margin: number): boolean {
  const far = (b.w + b.d) / 2 + margin * 2; // beyond this, whichever way it's turned
  if (Math.abs(x - b.x) > far || Math.abs(z - b.z) > far) return false;
  if (b.round) return Math.hypot(x - b.x, z - b.z) <= b.w / 2 + margin;
  const [lx, lz] = turn(x - b.x, z - b.z, -b.rot);
  return Math.abs(lx) <= b.w / 2 + margin && Math.abs(lz) <= b.d / 2 + margin;
}

export class Solids {
  private entries = new Map<string, Entry>();
  /** Told of anything new: where it is and how far it spreads. */
  onAdd: (x: number, z: number, radius: number) => void = () => {};

  // Where what you stand on isn't what you see (stepping stones), `footholds`
  // are the stones you see: climbing up puts you on one of those.
  add(id: string, x: number, z: number, blocks: Block[], footholds: Block[] = [], hill?: Hill) {
    const radius = Math.max(0, hill ? Math.hypot(hill.x - x, hill.z - z) + hill.radius : 0, ...blocks.map(b => Math.hypot(b.x - x, b.z - z) + Math.max(b.w, b.d)));
    this.entries.set(id, { blocks, footholds, hill, x, z, radius });
    this.onAdd(x, z, radius);
  }
  remove(id: string) { this.entries.delete(id); }
  // Everything in it, to be copied elsewhere.
  all(): { id: string; blocks: Block[]; footholds: Block[] }[] { return [...this.entries].map(([id, e]) => ({ id, blocks: e.blocks, footholds: e.footholds })); }

  // Highest surface you could stand on here with your feet at `feet`, if any.
  floorAt(x: number, z: number, feet: number): number | null {
    let best: number | null = null;
    for (const e of this.entries.values()) {
      if (!isNear(e, x, z)) continue;
      for (const b of e.blocks) if (b.y1 <= feet + STEP_UP && (best === null || b.y1 > best) && over(b, x, z, 0)) best = b.y1;
      const top = e.hill?.top(x, z) ?? null;
      if (top !== null && top <= feet + STEP_UP && (best === null || top > best)) best = top;
    }
    return best;
  }

  // body: how far you reach round (x, z), or 0 for whether that spot itself is in stone.
  blocked(x: number, z: number, feet: number, body = BODY_RADIUS): boolean {
    for (const e of this.entries.values()) {
      if (!isNear(e, x, z)) continue;
      for (const b of e.blocks) if (b.y1 > feet + STEP_UP && b.y0 < feet + HEADROOM && over(b, x, z, body)) return true;
      if (!e.hill) continue;
      const high = (px: number, pz: number) => (e.hill!.top(px, pz) ?? -Infinity) > feet + STEP_UP;
      if (high(x, z) || (body && ROUND.some(([c, s]) => high(x + c * body, z + s * body)))) return true;
    }
    return false;
  }

  // Where you'd climb out of water at `level` onto low stonework, heading along
  // the unit vector (dx, dz): a spot to stand and its height. Null if there's
  // none in reach, or it's low enough just to walk up.
  ledge(x: number, z: number, dx: number, dz: number, feet: number, level: number): { x: number; z: number; top: number } | null {
    const standing = (px: number, pz: number) => {
      const top = this.floorAt(px, pz, level + CLIMB - STEP_UP);
      return top !== null && top > feet + STEP_UP && !this.blocked(px, pz, top) ? { x: px, z: pz, top } : null;
    };
    for (let d = BODY_RADIUS; d <= CLIMB_REACH; d += 0.1) {
      const px = x + dx * d, pz = z + dz * d, edge = standing(px, pz);
      if (!edge) continue;
      let near: Block | null = null, nearest = 2; // metres along to a stone you can see
      for (const e of this.entries.values()) {
        if (!isNear(e, px, pz)) continue;
        for (const b of e.footholds) {
          const off = Math.hypot(b.x - px, b.z - pz);
          if (off < nearest && standing(b.x, b.z)) { near = b; nearest = off; }
        }
      }
      return (near && standing(near.x, near.z)) ?? standing(px + dx * 0.4, pz + dz * 0.4) ?? edge;
    }
    return null;
  }

  // Where you'd haul yourself up from firm ground onto something too tall to
  // step onto but no higher than CLIMB, right in front of you along the unit
  // vector (dx, dz): a spot to stand and its height, and whether there's more
  // to walk on beyond. Null if there's nothing, or no room up there, as on a thin wall.
  mantle(x: number, z: number, dx: number, dz: number, feet: number): { x: number; z: number; top: number; beyond: boolean } | null {
    const topAt = (d: number) => {
      const px = x + dx * d, pz = z + dz * d, top = this.floorAt(px, pz, feet + CLIMB - STEP_UP);
      return top !== null && top > feet + STEP_UP && !this.blocked(px, pz, top) ? top : null;
    };
    for (let d = BODY_RADIUS; d <= MANTLE_REACH; d += 0.1) {
      if (topAt(d) === null) continue;
      const on = d + 0.4, top = topAt(on);
      return top === null ? null : { x: x + dx * on, z: z + dz * on, top, beyond: topAt(on + 1.2) !== null };
    }
    return null;
  }

  // How far a ball flies from `from` along `dir` (a unit vector) before it
  // strikes something, if it does within `far` metres.
  strike(from: Spot, dir: Spot, far: number): number | null {
    let nearest = far;
    for (const e of this.entries.values()) {
      // Passing it by entirely?
      const ex = e.x - from.x, ez = e.z - from.z, level = Math.hypot(dir.x, dir.z) || 1e-6;
      if (Math.abs(ex * dir.z - ez * dir.x) / level > e.radius || Math.hypot(ex, ez) - e.radius > nearest) continue;
      for (const b of e.blocks) {
        const [x, z] = turn(from.x - b.x, from.z - b.z, -b.rot), [dx, dz] = turn(dir.x, dir.z, -b.rot);
        const size = b.round ? 0.45 : 0.5; // a column's corners are rounded off
        // In and out between each pair of faces.
        let into = 0, out = nearest;
        for (const [p, d, lo, hi] of [[x, dx, -b.w * size, b.w * size], [z, dz, -b.d * size, b.d * size], [from.y, dir.y, b.y0, b.y1]]) {
          if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) out = -1; continue; }
          const s = (lo - p) / d, t = (hi - p) / d;
          into = Math.max(into, Math.min(s, t));
          out = Math.min(out, Math.max(s, t));
        }
        if (into < out && into > 0) nearest = into;
      }
      if (e.hill) for (let d = 0.5; d < nearest; d += 0.5) {
        const top = e.hill.top(from.x + dir.x * d, from.z + dir.z * d);
        if (top !== null && from.y + dir.y * d < top) { nearest = d; break; }
      }
    }
    return nearest < far ? nearest : null;
  }

  // Whether something stands on the ground here, or so low over it that nothing would grow.
  covers(x: number, z: number, ground: number): boolean {
    for (const e of this.entries.values()) {
      if (!isNear(e, x, z)) continue;
      for (const b of e.blocks) if (b.y1 > ground && b.y0 < ground + 0.6 && over(b, x, z, 0.08)) return true;
      if ((e.hill?.top(x, z) ?? -Infinity) > ground + 0.05) return true; // not if that's the ground meant, as on a waterfall's headland
    }
    return false;
  }
}

const isNear = (e: Entry, x: number, z: number) => (x - e.x) ** 2 + (z - e.z) ** 2 < (e.radius + 2) ** 2;
