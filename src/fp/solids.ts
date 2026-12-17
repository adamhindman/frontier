// Things you can stand on and bump into: lists of upright blocks in world metres.

const STEP_UP = 0.65;     // tallest ledge you can walk up
const HEADROOM = 1.8;
const BODY_RADIUS = 0.3;
const CLIMB = 1.2;       // metres above the water you can haul yourself up out of it
const CLIMB_REACH = 0.9;  // metres ahead of you

export interface Block {
  x: number; z: number;   // centre
  rot: number;            // about the vertical axis
  w: number; d: number;   // footprint
  y0: number; y1: number; // bottom and top
  round?: boolean;        // a column, w across
  tint?: string;          // drawn in this colour rather than as bare stone
  top?: 'ridge' | 'point'; // drawn narrowing to a ridge along its width, like a gabled roof, or to a point
}

interface Entry { blocks: Block[]; footholds: Block[]; x: number; z: number; radius: number }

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
  add(id: string, x: number, z: number, blocks: Block[], footholds: Block[] = []) {
    const radius = Math.max(0, ...blocks.map(b => Math.hypot(b.x - x, b.z - z) + Math.max(b.w, b.d)));
    this.entries.set(id, { blocks, footholds, x, z, radius });
    this.onAdd(x, z, radius);
  }
  remove(id: string) { this.entries.delete(id); }

  // Highest surface you could stand on here with your feet at `feet`, if any.
  floorAt(x: number, z: number, feet: number): number | null {
    let best: number | null = null;
    for (const e of this.entries.values()) {
      if (!isNear(e, x, z)) continue;
      for (const b of e.blocks) if (b.y1 <= feet + STEP_UP && (best === null || b.y1 > best) && over(b, x, z, 0)) best = b.y1;
    }
    return best;
  }

  blocked(x: number, z: number, feet: number): boolean {
    for (const e of this.entries.values()) {
      if (!isNear(e, x, z)) continue;
      for (const b of e.blocks) if (b.y1 > feet + STEP_UP && b.y0 < feet + HEADROOM && over(b, x, z, BODY_RADIUS)) return true;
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

  // Whether something stands on the ground here, or so low over it that nothing would grow.
  covers(x: number, z: number, ground: number): boolean {
    for (const e of this.entries.values()) {
      if (!isNear(e, x, z)) continue;
      for (const b of e.blocks) if (b.y1 > ground && b.y0 < ground + 0.6 && over(b, x, z, 0.08)) return true;
    }
    return false;
  }
}

const isNear = (e: Entry, x: number, z: number) => (x - e.x) ** 2 + (z - e.z) ** 2 < (e.radius + 2) ** 2;
