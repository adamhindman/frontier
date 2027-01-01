// Settling down to rest and getting up again, as you see it: you lie down in
// your bedroll, then your eyes close. Swept under by a river, they just close.
// Headless; main.ts moves the camera and index.html's #asleep is the eyelids.

const LIE_DOWN = 2.6, GET_UP = 1.7, GET_UP_FAST = 0.7; // seconds
const CLOSE = 1.4, OPEN = 1.1;
const GLIDE = 1.6;       // getting over to the bed
const NEARLY = 0.2;      // the share of the walk there left when you begin to lie down, if you walk there first
const EYES_FIRST = 0.4;  // eyes must be this far open before you get up

// Worn out, your eyes keep falling shut by themselves, more often and for
// longer the more tired you are.
const DROWSY = 25;                     // energy below which you nod off
const NOD_EVERY = [14, 4];             // seconds between nods, at DROWSY and at no energy
const NOD_CLOSE = 0.45, NOD_OPEN = 0.6; // seconds
const NOD_HOLD = [0.15, 1.1];          // seconds shut, at DROWSY and at no energy

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = ([a, b]: number[], t: number) => a + (b - a) * t;

export class Repose {
  private lying = 0;
  private shut = 0;
  private toBed = 0;
  private walk = 0;
  private inBed = false;
  private nod = 0;                 // 0 open to 1 shut, when nodding off
  private nodTime = -1;            // seconds into the present nod, or -1 between them
  private nextNod = NOD_EVERY[0];  // seconds till the next

  // Nods off now and then while energy is low and you're up and about.
  drowse(dt: number, energy: number, awake: boolean) {
    const tired = awake ? Math.min(1, Math.max(0, 1 - energy / DROWSY)) : 0;
    if (this.nodTime < 0) {
      this.nod = 0;
      if (tired <= 0) { this.nextNod = NOD_EVERY[0] * (0.5 + Math.random()); return; }
      this.nextNod -= dt;
      if (this.nextNod <= 0) this.nodTime = 0;
      return;
    }
    this.nodTime += dt;
    const hold = lerp(NOD_HOLD, tired), t = this.nodTime;
    this.nod = t < NOD_CLOSE ? t / NOD_CLOSE : t < NOD_CLOSE + hold ? 1 : 1 - (t - NOD_CLOSE - hold) / NOD_OPEN;
    if (!awake) this.nod = 0;
    if (this.nod <= 0 && t > NOD_CLOSE) {
      this.nod = 0;
      this.nodTime = -1;
      this.nextNod = lerp(NOD_EVERY, tired) * (0.7 + 0.6 * Math.random());
    }
  }

  // You start to rest, in your bed or where you are.
  // walk: seconds to get to the bedside before you lie down, if you can't do both at once.
  start(inBed: boolean, walk = 0) {
    this.inBed = inBed;
    this.walk = walk;
    if (inBed) this.toBed = 1;
  }

  // You find yourself lying down with your eyes shut, having passed out.
  comeRound() {
    this.inBed = true;
    this.lying = this.shut = 1;
    this.toBed = 0;
  }

  // hurry: you're trying to walk off.
  update(dt: number, resting: boolean, hurry: boolean) {
    this.toBed = Math.max(0, this.toBed - dt / (this.walk || GLIDE));
    if (resting) {
      if (this.inBed && (!this.walk || this.toBed < NEARLY)) this.lying = Math.min(1, this.lying + dt / LIE_DOWN);
      if (!this.isSettling(resting)) this.shut = Math.min(1, this.shut + dt / CLOSE);
    } else {
      this.shut = Math.max(0, this.shut - dt / OPEN);
      if (this.shut <= 1 - EYES_FIRST) this.lying = Math.max(0, this.lying - dt / (hurry ? GET_UP_FAST : GET_UP));
    }
  }

  // Still lying down: no time passes until you have.
  isSettling(resting: boolean) { return resting && this.inBed && this.lying < 1; }

  get down() { return ease(this.lying); }     // 0 standing, 1 lying in bed
  get lids() { return ease(this.shut); }      // 0 open, 1 shut
  get shown() { return Math.max(this.lids, ease(Math.max(0, this.nod))); } // the lids as you see them, nodding off included
  get away() { return ease(this.toBed); }     // 1 where you were when you turned in, 0 at the bed
}
