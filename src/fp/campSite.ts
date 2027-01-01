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

// Where they go with a shelter over the bed (campShelter.ts), open towards the
// fire: the pack outside one end, and the seat at the mouth, under the edge of
// the roof, so you can work out of the rain. The bed stays as near as it can to
// where it is now. Null if there's no room for one round the fire.
const SHELTERED = {
  fromFire: [2.4, 2.8, 3.2],           // metres to the bed's middle, so the roof's edge is clear of the flames
  steepest: 0.6,                       // most the ground may rise and fall under it all
  across: [-0.95, -0.4, 0.2, 0.7, 1.1], along: [-1.25, -0.6, 0, 0.6, 1.25], // the ground it covers, across towards the fire
  seat: { across: 0.72, along: -0.55 },
  packs: [[0, 1.55], [0, -1.55], [0.75, 0.8]],
};
export function findShelterSpot(fire: Spot | null, bed: Spot & { heading: number }, you: Spot, ground: CampGround): (CampSpot & { open: 1 | -1 }) | null {
  let best: { x: number; z: number; heading: number; open: 1 | -1 } | null = null, least = Infinity;
  const consider = (x: number, z: number, heading: number, open: 1 | -1, score: number) => {
    if (score >= least) return;
    const heights: number[] = [];
    for (const u of SHELTERED.along) for (const v of SHELTERED.across) {
      const p = spotOn(x, z, heading, v * open, u);
      // You mustn't be where its roof comes down.
      if (!ground.isClear(p.x, p.z) || (v < 0.6 && Math.hypot(p.x - you.x, p.z - you.z) < 0.6)) return;
      heights.push(ground.height(p.x, p.z));
    }
    const rise = Math.max(...heights) - Math.min(...heights);
    if (rise > SHELTERED.steepest || score + rise >= least) return;
    least = score + rise;
    // Your head goes at the higher end.
    const head = spotOn(x, z, heading, 0, 1), foot = spotOn(x, z, heading, 0, -1);
    best = ground.height(head.x, head.z) >= ground.height(foot.x, foot.z) ? { x, z, heading, open } : { x, z, heading: heading + Math.PI, open: -open as 1 | -1 };
  };
  if (fire) {
    for (const d of SHELTERED.fromFire) for (let i = 0; i < AROUND * 2; i++) {
      const a = i / (AROUND * 2) * Math.PI * 2, x = fire.x + Math.cos(a) * d, z = fire.z + Math.sin(a) * d;
      consider(x, z, -a, -1, Math.hypot(x - bed.x, z - bed.z) * 0.5);
    }
  } else {
    // With no fire, it's open on your side.
    const open = Math.sign((you.x - bed.x) * Math.cos(bed.heading) - (you.z - bed.z) * Math.sin(bed.heading)) === -1 ? -1 : 1;
    for (const d of [0, 0.5, 1, 1.5]) for (let i = 0; i < (d ? 8 : 1); i++) {
      const a = i / 8 * Math.PI * 2;
      consider(bed.x + Math.cos(a) * d, bed.z + Math.sin(a) * d, bed.heading, open, d * 0.5);
    }
  }
  if (!best) return null;
  const { x, z, heading, open } = best as { x: number; z: number; heading: number; open: 1 | -1 };
  const at = (across: number, along: number) => spotOn(x, z, heading, across * open, along);
  const [px, pz] = SHELTERED.packs.map(([v, u]) => at(v, u)).filter((p, i, all) => i === all.length - 1 || (ground.isClear(p.x, p.z) && Math.hypot(p.x - you.x, p.z - you.z) > YOUR_ROOM)).map(p => [p.x, p.z])[0];
  const seat = at(SHELTERED.seat.across, SHELTERED.seat.along), out = at(5, 0), to = fire ?? out;
  return {
    x, z, heading, open, packX: px, packZ: pz, packFacing: Math.atan2(to.x - px, to.z - pz),
    seat: { x: seat.x, z: seat.z, facing: Math.atan2(seat.x - to.x, seat.z - to.z) },
  };
}

const SEAT = { from:[1.7, 2, 2.4], room: 0.65, across: 0.35, step: 0.6 }; // metres: from the fire, from the bed, pack and you, half its length, and the most the ground may differ from the fire's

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
