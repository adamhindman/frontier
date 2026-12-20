// Settling down to rest and getting up again, as you see it: you lie down in
// your bedroll, then your eyes close. Swept under by a river, they just close.
// Headless; main.ts moves the camera and index.html's #asleep is the eyelids.

const LIE_DOWN = 2.6, GET_UP = 1.7, GET_UP_FAST = 0.7; // seconds
const CLOSE = 1.4, OPEN = 1.1;
const GLIDE = 1.6;       // getting over to the bed
const EYES_FIRST = 0.4;  // eyes must be this far open before you get up

const ease = (t: number) => t * t * (3 - 2 * t);

export class Repose {
  private lying = 0;
  private shut = 0;
  private toBed = 0;
  private inBed = false;

  // You start to rest, in your bed or where you are.
  start(inBed: boolean) {
    this.inBed = inBed;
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
    this.toBed = Math.max(0, this.toBed - dt / GLIDE);
    if (resting) {
      if (this.inBed) this.lying = Math.min(1, this.lying + dt / LIE_DOWN);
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
  get away() { return ease(this.toBed); }     // 1 where you were when you turned in, 0 at the bed
}
