// Where the bedroll, pack and seat go when you make camp: on the flattest clear
// ground round the fire, and for choice with the bed under a tree. In metres, z
// southward. Headless.

export interface CampGround {
  isClear(x: number, z: number): boolean;
  height(x: number, z: number): number;
  cover?(x: number, z: number): number; // how much of the rain is kept off there, from 0 to 1
}

// heading is the way the head end points, as the player's yaw; packFacing is
// a turn about the vertical from facing +z.
export interface CampSpot {
  x: number; z: number; heading: number; packX: number; packZ: number; packFacing: number;
  seat: SeatSpot | null; // null if there's no room for one
}
export interface SeatSpot { x: number; z: number; facing: number } // facing: your yaw when you sit on it

export const BED = { length: 2, width: 0.75 };
const FROM_FIRE = [1.9, 2.4, 3];  // from the fire's middle to the bed's
const STEEPEST = 1.1;             // most the ground may rise and fall under the bed: about 50° lying across a slope, so nearly anywhere you can stand
const COVER = 0.9;                // metres of rise that lying wholly out of the rain is worth: right under a tree, most of that, which outweighs where the bed lies round the fire
const YOUR_ROOM = 0.5;           // kept clear round where you stand
const AROUND = 16;

type Spot = { x: number; z: number };

// centre is the fire, or the spot before you if there's none. Null if there's
// no room anywhere round it.
export function findCampSpot(centre: Spot, you: Spot, hasFire: boolean, ground: CampGround): CampSpot | null {
  const toYou = Math.atan2(you.z - centre.z, you.x - centre.x);
  const options: { x: number; z: number; heading: number; score: number }[] = [];
  const consider = (x: number, z: number, heading: number, score: number) => {
    const at = (across: number, along: number) => spotOn(x, z, heading, across, along);
    const dx = you.x - x, dz = you.z - z;
    const across = dx * Math.cos(heading) - dz * Math.sin(heading), along = -dx * Math.sin(heading) - dz * Math.cos(heading);
    if (Math.abs(across) < BED.width / 2 + YOUR_ROOM && Math.abs(along) < BED.length / 2 + YOUR_ROOM) return;
    const heights: number[] = [];
    for (const u of [-1.05, -0.5, 0, 0.5, 1.05]) for (const v of [-0.42, 0, 0.42]) {
      const p = at(v, u);
      if (!ground.isClear(p.x, p.z)) return;
      heights.push(ground.height(p.x, p.z));
    }
    const rise = Math.max(...heights) - Math.min(...heights);
    if (rise > STEEPEST) return;
    // Your head goes at the higher end.
    const head = at(0, 1), foot = at(0, -1);
    options.push({ x, z, heading: ground.height(head.x, head.z) >= ground.height(foot.x, foot.z) ? heading : heading + Math.PI, score: score + rise - COVER * (ground.cover?.(x, z) ?? 0) });
  };

  // With no fire, right in front of you, lying across your way if it can.
  if (!hasFire) for (let i = 0; i < 4; i++) {
    const turned = i * Math.PI / 4;
    consider(centre.x, centre.z, -toYou + turned, -0.4 + 0.05 * i);
  }
  for (const d of FROM_FIRE) for (let i = 0; i < AROUND; i++) {
    const a = i / AROUND * Math.PI * 2;
    const off = Math.abs(Math.atan2(Math.sin(a - toYou), Math.cos(a - toYou)));
    // Long side to the fire, and for choice beyond it and a little to one side, where you see both.
    consider(centre.x + Math.cos(a) * d, centre.z + Math.sin(a) * d, -a, (d - FROM_FIRE[0]) * 0.15 + Math.abs(off - 2.4) * 0.2);
  }

  for (const { x, z, heading } of options.sort((a, b) => a.score - b.score)) {
    const out = Math.sign((x - centre.x) * Math.cos(heading) - (z - centre.z) * Math.sin(heading)) || 1;
    for (const [across, along] of [[0.8 * out, 0.6], [0, 1.45], [-0.8 * out, 0.6], [0.8 * out, -0.5], [0, -1.45]]) {
      const p = spotOn(x, z, heading, across, along);
      if (!ground.isClear(p.x, p.z) || Math.hypot(p.x - you.x, p.z - you.z) < YOUR_ROOM) continue;
      const to = hasFire ? centre : { x, z };
      return {
        x, z, heading, packX: p.x, packZ: p.z, packFacing: Math.atan2(to.x - p.x, to.z - p.z),
        seat: findSeat(to, you, { x, z, heading }, p, ground),
      };
    }
  }
  return null;
}

const SEAT = { from: [1.7, 2, 2.4], room: 0.65, across: 0.35, step: 0.6 }; // metres: from the fire, from the bed, pack and you, half its length, and the most the ground may differ from the fire's

// Facing the fire, or the bed if there's none, a little to one side of you.
function findSeat(centre: Spot, you: Spot, bed: { x: number; z: number; heading: number }, pack: Spot, ground: CampGround): SeatSpot | null {
  const toYou = Math.atan2(you.z - centre.z, you.x - centre.x);
  const taken = [pack, you, ...[-1, -0.5, 0, 0.5, 1].map(along => spotOn(bed.x, bed.z, bed.heading, 0, along))];
  let best: SeatSpot | null = null, least = Infinity;
  for (const d of SEAT.from) for (let i = 0; i < AROUND; i++) {
    const a = i / AROUND * Math.PI * 2, x = centre.x + Math.cos(a) * d, z = centre.z + Math.sin(a) * d;
    const off = Math.abs(Math.atan2(Math.sin(a - toYou), Math.cos(a - toYou)));
    const step = Math.abs(ground.height(x, z) - ground.height(centre.x, centre.z));
    const score = (d - SEAT.from[0]) * 0.5 + Math.abs(off - 0.9) * 0.3 + step;
    if (score >= least || step > SEAT.step) continue;
    const facing = Math.atan2(x - centre.x, z - centre.z);
    const spots = [-1, 0, 1].map(s => spotOn(x, z, facing, SEAT.across * s, 0));
    if (!spots.every(p => ground.isClear(p.x, p.z) && taken.every(t => Math.hypot(t.x - p.x, t.z - p.z) > SEAT.room))) continue;
    least = score;
    best = { x, z, facing };
  }
  return best;
}

// A spot on or beside a bed: metres to the right of its middle, and towards its head.
export function spotOn(x: number, z: number, heading: number, across: number, along: number): Spot {
  return {
    x: x + Math.cos(heading) * across - Math.sin(heading) * along,
    z: z - Math.sin(heading) * across - Math.cos(heading) * along,
  };
}
