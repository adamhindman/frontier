// The murmur of a place with people in it: a village, a homestead or the
// expedition's camp. Those within hearing talk by turns, a few at once where
// there are many, each from where they are and in a voice of their own, in
// syllables that are nobody's language (sound.ts `murmur`). It's only a din:
// what's said to you is in talk.ts. They're hushed at night.

import { isNight } from './herds';
import type { Sound } from './sound';
import type { Villager } from './village';

/** Someone who may be heard, and where they are in the world, in metres. */
export interface Speaker { villager: Villager; x: number; z: number }

const HEARD = 75;      // metres: voices fade out by here
const TALKING = 0.15;  // how many of those within hearing are in conversation at once, as a share
const MOST = 5;        // and at most
const HUSHED = 0.35;   // how many of those still talk at night, as a share
const PAUSE = [1, 4];  // seconds each is quiet after saying something, before they or another may go on
const EVERY = 0.18;    // seconds between looking for someone else to begin
const BEGINS = 0.15;   // the chance someone does then, so that there are lulls
const CANVAS = 0.55;   // how much of the loudness comes through a tent's walls

export class Murmur {
  private next = 0;
  private talking = new Map<Villager, number>(); // seconds until each is done, and has paused
  private pitches = new WeakMap<Villager, number>();

  constructor(private sound: Pick<Sound, 'murmur'>) {}

  // Every frame. You're at (x, z) metres, facing `yaw`, perhaps inside a tent. `about` gives everyone who may be near.
  update(dt: number, about: () => Speaker[], x: number, z: number, yaw: number, hour: number, inTent: boolean) {
    for (const [v, left] of this.talking) if (left > dt) this.talking.set(v, left - dt); else this.talking.delete(v);
    if ((this.next -= dt) > 0 || !dt) return;
    this.next = EVERY;
    if (Math.random() > BEGINS) return;
    // Whoever you've spoken to is attending to you, and what they say is on screen.
    const near = about().filter(s => !s.villager.hurt && s.villager.heeding <= 0)
      .map(s => ({ ...s, d: Math.hypot(s.x - x, s.z - z) })).filter(s => s.d < HEARD);
    if (!near.length) return;
    const most = Math.max(1, Math.round(Math.min(MOST, near.length * TALKING) * (isNight(hour) ? HUSHED : 1)));
    if (this.talking.size >= most) return;
    const free = near.filter(s => !this.talking.has(s.villager));
    if (!free.length) return;
    const { villager, d, ...at } = free[Math.floor(Math.random() * free.length)], { woman, child } = villager.person.who;
    let pitch = this.pitches.get(villager);
    if (!pitch) this.pitches.set(villager, pitch = (child ? 270 : woman ? 180 : 105) * (0.88 + Math.random() * 0.28));
    const dx = at.x - x, dz = at.z - z, away = d / HEARD;
    const lasts = this.sound.murmur({ pitch, throat: child ? 1.3 : woman ? 1.15 : 1 },
      (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(d, 2) * 0.8, (1 - away) ** 2 * (inTent ? CANVAS : 1), Math.max(away, inTent ? 0.7 : 0));
    if (lasts) this.talking.set(villager, lasts + PAUSE[0] + Math.random() * (PAUSE[1] - PAUSE[0]));
  }
}
