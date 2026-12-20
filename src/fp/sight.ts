// Lines of sight over the terrain, in world metres.

export interface Point { x: number; y: number; z: number }
type Ground = (x: number, z: number) => number;

// Where a ray first meets the ground, or null within maxDistance. dir is a unit vector.
export function castToGround(from: Point, dir: Point, maxDistance: number, ground: Ground): (Point & { distance: number }) | null {
  let before = 0;
  for (let t = 1; t < maxDistance;) {
    const gap = from.y + dir.y * t - ground(from.x + dir.x * t, from.z + dir.z * t);
    if (gap <= 0) {
      // Crossed the surface since the last step: home in on it.
      let lo = before, hi = t;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (from.y + dir.y * mid > ground(from.x + dir.x * mid, from.z + dir.z * mid)) lo = mid; else hi = mid;
      }
      const x = from.x + dir.x * hi, z = from.z + dir.z * hi;
      return { x, z, y: ground(x, z), distance: hi };
    }
    before = t;
    t += Math.min(40, Math.max(0.5, gap * 0.4)); // stride out when high above the ground
  }
  return null;
}

// How far to raise your gaze (pitch, in radians) so it isn't on ground nearer
// than `near`: no further than it takes, and not at all if it's clear already.
// yaw is the player's: 0 looks along -z.
export function raiseGaze(from: Point, yaw: number, pitch: number, near: number, ground: Ground): number {
  for (let p = pitch; p < 1.2; p += 0.005) {
    const dir = { x: -Math.sin(yaw) * Math.cos(p), y: Math.sin(p), z: -Math.cos(yaw) * Math.cos(p) };
    if (!castToGround(from, dir, near, ground)) return p;
  }
  return pitch;
}

// Whether the ground leaves a clear line between two points, checked `every` so many metres.
export function canSee(from: Point, to: Point, ground: Ground, every = 12): boolean {
  const steps = Math.ceil(Math.min(200, Math.hypot(to.x - from.x, to.z - from.z) / every));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const y = from.y + (to.y - from.y) * t;
    if (ground(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t) > y) return false;
  }
  return true;
}
