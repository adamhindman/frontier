// Things you can stand on and bump into: lists of upright blocks in world metres.

const STEP_UP = 0.65;     // tallest ledge you can walk up
const HEADROOM = 1.8;
const BODY_RADIUS = 0.3;

export interface Block {
  x: number; z: number;   // centre
  rot: number;            // about the vertical axis
  w: number; d: number;   // footprint
  y0: number; y1: number; // bottom and top
  round?: boolean;        // a column, w across
  tint?: string;          // drawn in this colour rather than as bare stone
  top?: 'ridge' | 'point'; // drawn narrowing to a ridge along its width, like a gabled roof, or to a point
}

interface Entry { blocks: Block[]; x: number; z: number; radius: number }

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

  add(id: string, x: number, z: number, blocks: Block[]) {
    const radius = Math.max(0, ...blocks.map(b => Math.hypot(b.x - x, b.z - z) + Math.max(b.w, b.d)));
    this.entries.set(id, { blocks, x, z, radius });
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
