// What the herds sound like from where you stand: hoofbeats as they move off,
// louder and quicker the faster they go, heavy for bison and light for goats;
// an alarm as they bolt (a deer's blow, a horse's snort, a bison's bellow); a
// warning stamp or snort while they watch you; and now and then a call from a
// grazing herd. Wolves pad by silently; their howls carry for miles at night,
// from packs far beyond sight as well as near ones. Sounds only: herds.ts
// decides what they do.

import { isNight, type Animal, type Herd, type Herds } from './herds';
import type { AnimalCall, Sound } from './sound';

interface Voice {
  heavy: number;       // how heavy the tread, 0 to 1
  alarm?: AnimalCall;  // as the herd bolts
  warn?: AnimalCall;   // now and then while it watches you
  calm?: AnimalCall;   // now and then while it grazes
  every: number;       // seconds between calls from a grazing herd, on average
  silent?: boolean;    // no footfalls
  near?: number;       // metres it's heard within, if not HEARD
}
const HOWLS_HEARD = 3200; // metres
const VOICES: Record<string, Voice> = {
  wolf:  { heavy: 0, alarm: 'woof', every: Infinity, silent: true },
  deer:  { heavy: 0.3, alarm: 'blow', warn: 'stamp', every: Infinity }, // deer keep quiet
  moose: { heavy: 0.9, alarm: 'grunt', warn: 'grunt', calm: 'grunt', every: 90 },
  bison: { heavy: 1, alarm: 'bellow', calm: 'bellow', every: 22 },
  horse: { heavy: 0.6, alarm: 'snort', warn: 'snort', calm: 'whinny', every: 50 },
  sheep: { heavy: 0.12, alarm: 'bleat', calm: 'bleat', every: 9 },
  goat:  { heavy: 0.08, alarm: 'goat', calm: 'goat', every: 16 },
  rabbit: { heavy: 0, alarm: 'thump', every: Infinity, silent: true, near: 60 }, // heard only close by
};

const HEARD = 320;     // metres: hoofbeats and calls fade out by here
const MOST_HOOVES = 6; // the nearest few in a herd sound for all of them
const PER_FRAME = 10;  // hoofbeats at most in one frame

export class HerdSound {
  private last = new Map<Herd, { mode: string; next: number; howling: boolean }>();
  private strides = new WeakMap<Animal, number>(); // which quarter of its stride each was in
  private distant = 20; // seconds until a far pack howls, at night

  constructor(private sound: Sound) {}

  // Every frame. You're at (x, z) metres, facing `yaw`; m metres to a tile.
  update(dt: number, herds: Herds, x: number, z: number, yaw: number, m: number, hour: number) {
    const heard = (ax: number, az: number, far = HEARD) => {
      const dx = ax - x, dz = az - z, d = Math.hypot(dx, dz) || 1;
      return { pan: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d * 0.8, level: Math.max(0, 1 - d / far) ** 1.6, d };
    };
    const howl = (wolves: number, ax: number, az: number) => {
      const h = heard(ax, az, HOWLS_HEARD);
      this.sound.howl(wolves, h.pan, Math.max(0, 1 - h.d / HOWLS_HEARD) ** 1.1, Math.min(1, h.d / HOWLS_HEARD));
    };
    // Now and then at night, a pack somewhere out of sight.
    if (isNight(hour) && (this.distant -= dt) < 0) {
      const far = herds.packsNear(x, z, m, HOWLS_HEARD).filter(p => !herds.live.has(p.id));
      if (far.length) {
        const p = far[Math.floor(Math.random() * far.length)];
        howl(2 + Math.floor(Math.random() * 5), p.x, p.z);
      }
      this.distant = 40 + Math.random() * 110;
    }
    let hooves = 0;
    const seen = new Set<Herd>();
    for (const herd of herds.live.values()) {
      seen.add(herd);
      const voice = VOICES[herd.plan.kind];
      if (!voice || !herd.animals.length) continue; // none left alive
      let was = this.last.get(herd);
      if (!was) this.last.set(herd, was = { mode: herd.mode, next: Math.random() * voice.every, howling: false });
      const middle = heard(herd.x, herd.z, voice.near);
      if (herd.howling >= 0 && !was.howling) howl(herd.animals.length, herd.x, herd.z);
      was.howling = herd.howling >= 0;

      // An alarm as they bolt; a warning now and then as they watch you.
      if (herd.mode !== was.mode) {
        if (herd.mode === 'flee' && voice.alarm) this.sound.call(voice.alarm, middle.pan, middle.level);
        if (herd.mode === 'wary' && voice.warn && Math.random() < 0.6) this.sound.call(voice.warn, middle.pan, middle.level);
        was.mode = herd.mode;
        was.next = herd.mode === 'wary' ? 4 + Math.random() * 6 : Math.random() * voice.every;
      }
      was.next -= dt;
      if (was.next < 0) {
        if (herd.mode === 'calm' && voice.calm) {
          // From one of them, not the middle.
          const a = herd.animals[Math.floor(Math.random() * herd.animals.length)];
          const h = heard(a.x, a.z);
          this.sound.call(voice.calm, h.pan, h.level);
          was.next = voice.every * (0.4 + Math.random() * 1.2) / Math.sqrt(herd.animals.length / 4);
        } else if (herd.mode === 'wary' && voice.warn) {
          this.sound.call(voice.warn, middle.pan, middle.level * 0.8);
          was.next = 6 + Math.random() * 10;
        } else was.next = 5;
      }

      // Hoofbeats: four to a stride, from the nearest few, standing in for the rest.
      if (middle.level <= 0 || voice.silent) continue;
      const moving = herd.animals.filter(a => a.m.speed > 0.6);
      if (!moving.length) continue;
      const nearest = moving.map(a => ({ a, d: Math.hypot(a.x - x, a.z - z) })).sort((p, q) => p.d - q.d).slice(0, MOST_HOOVES);
      const many = Math.sqrt(moving.length / nearest.length);
      for (const { a } of nearest) {
        const quarter = Math.floor(a.m.phase * 4), before = this.strides.get(a);
        this.strides.set(a, quarter);
        if (before === undefined || before === quarter || hooves >= PER_FRAME) continue;
        hooves++;
        const h = heard(a.x, a.z), pace = Math.min(1.5, a.m.speed / 4);
        this.sound.hoof(h.pan, h.level * many * (0.25 + 0.6 * pace), voice.heavy);
      }
    }
    for (const herd of this.last.keys()) if (!seen.has(herd)) this.last.delete(herd);
  }

  clear() { this.last.clear(); }
}
