// Hunger: how long since you were full, what that does to you, and what a meal
// is worth. The player hears it rather than reading it off a meter: Stomach
// says when it rumbles. Pure rules: no DOM, no Three.js.

// In hours since you were full.
export const HUNGRY = 12;   // your stomach rumbles, and you'd eat if you could
export const STARVING = 24; // it growls, you stop healing, and you begin to weaken
export const WASTING = 48;  // your health goes fast
const WEAKEST = 72;

export const STEAK_HOURS = 12; // what one takes off your hunger
const ASLEEP = 0.5;            // how fast you get hungry at rest, against awake

const HEALTH_LOSS = { starving: 5, wasting: 25 }; // a day

// What being at your weakest does.
export const WEAKNESS = {
  slower: 0.25,     // share of your pace on foot lost
  effort: 0.5,      // more energy for each step
  poorSleep: 0.5,   // share of the energy rest gives lost
  cold: 0.25,       // warmth lost faster
};

const STAGES = ['fed', 'hungry', 'starving', 'wasting'] as const;
export type HungerStage = typeof STAGES[number];

export function hungerStage(hunger: number): HungerStage {
  return hunger >= WASTING ? 'wasting' : hunger >= STARVING ? 'starving' : hunger >= HUNGRY ? 'hungry' : 'fed';
}

// How weak hunger has made you: 0 until you're starving, rising steadily to 1.
export function weakness(hunger: number): number {
  return Math.max(0, Math.min(1, (hunger - STARVING) / (WEAKEST - STARVING)));
}

// Health lost to hunger in a day.
export function hungerHealthLoss(hunger: number): number {
  const stage = hungerStage(hunger);
  return stage === 'starving' || stage === 'wasting' ? HEALTH_LOSS[stage] : 0;
}

export function growHungry(hunger: number, days: number, resting: boolean): number {
  return hunger + days * 24 * (resting ? ASLEEP : 1);
}

// Your hunger after a steak. However long you've gone without, the first stops you wasting.
export function afterSteak(hunger: number): number {
  return Math.max(0, Math.min(hunger, WASTING) - STEAK_HOURS);
}

// ── What you hear ─────────────────────────────────────────────────────────────

export type StomachNoise = 'rumble' | 'growl';

const EVERY = { hungry: 4, starving: 2.5, wasting: 2.5 }; // hours between noises, more or less
const LEAST_GAP = 20; // real seconds, for when the day speeds by as you work
const NEWS_GAP = 4;   // and before the noise that begins a stage, so they don't overlap

// When your stomach makes itself heard: as each stage begins, and now and then
// after that. Not while you sleep: what you slept through, you hear on waking.
export class Stomach {
  private heard: HungerStage;
  private hours = 0; // until the next
  private quiet = Infinity; // real seconds since the last

  constructor(hunger: number) {
    this.heard = hungerStage(hunger);
    this.wait();
  }

  update(hunger: number, days: number, dt: number, asleep: boolean): StomachNoise | null {
    this.hours -= days * 24;
    this.quiet += dt;
    const stage = hungerStage(hunger), worse = STAGES.indexOf(stage) - STAGES.indexOf(this.heard);
    if (worse < 0) { this.heard = stage; this.wait(); } // you've eaten
    if (stage === 'fed' || asleep) return null;
    if (worse > 0 ? this.quiet < NEWS_GAP : this.quiet < LEAST_GAP || this.hours > 0) return null;
    this.heard = stage;
    this.wait();
    this.quiet = 0;
    return stage === 'hungry' ? 'rumble' : 'growl';
  }

  private wait() { this.hours = this.heard === 'fed' ? 0 : EVERY[this.heard] * (0.7 + 0.6 * Math.random()); }
}
