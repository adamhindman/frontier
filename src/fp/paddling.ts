// How a canoe moves under paddle: it surges forward with each stroke and
// glides between, and turns in a curve rather than on the spot, since its keel
// won't let it slide sideways. All of that is against the water, which
// carries it along, and where the current is stronger at one end of the hull
// than the other, it swings the canoe round. Headless; main.ts reads it each frame and
// canoes.ts draws the paddle from its stroke.
//
// Angles are as the player's yaw: 0 faces north (-y), and turning left adds.

const CYCLE = 1.3;        // seconds a stroke takes, from catch to catch
export const PULL = 0.5;  // share of the stroke with the blade in the water
const RESPONSE = 0.25;    // the average push, as a share of top speed per second
const KEEL = 3;           // per second: how fast sideways drift dies away
const SWEEP_TORQUE = 2;   // radians per second², at the height of a turning stroke
const SPIN_DRAG = 1.6;    // per second
const LENGTH = 4.8;       // metres, as canoes.ts
export const BOW = 3.55, MIDDLE = 1.15, STERN = -1.25; // metres ahead of you, in the stern seat
const SWEEP_DRIVE = 0.5;  // a turning stroke's push forward, as a share of a straight one
const BACK_DRIVE = 0.6;   // a back stroke's, likewise

// Average of the push over a whole stroke, for a push of 1 at its height.
const MEAN_PUSH = (2 / Math.PI) * PULL;

export interface Water { bow: { x: number; y: number }; mid: { x: number; y: number }; stern: { x: number; y: number } }
const STILL: Water = { bow: { x: 0, y: 0 }, mid: { x: 0, y: 0 }, stern: { x: 0, y: 0 } };

export class Paddling {
  heading = 0;
  vx = 0; vy = 0;  // metres per second, east and south
  spin = 0;        // radians per second, left positive
  phase = 0;       // 0 to 1 through a stroke: pulling until PULL, then lifting the blade back
  side: 1 | -1 = 1; // which side the paddle is on: 1 right, -1 left
  stroking = false;
  sweep = 0;       // this stroke's turn: 1 left, -1 right, 0 straight
  back = false;    // this stroke pulls backwards
  strokes = 0;     // strokes begun so far

  // Afloat at last: the canoe points the way you face, moving as you were.
  launch(heading: number, vx: number, vy: number) {
    Object.assign(this, { heading, vx, vy, spin: 0, phase: 0, stroking: false });
  }

  get speed() { return this.vx * -Math.sin(this.heading) + this.vy * -Math.cos(this.heading); }

  // forward: 1 to paddle ahead, -1 back. turn: 1 left, -1 right. topSpeed in
  // metres per second, what steady paddling comes to. water: the current at
  // the bow, middle and stern, metres per second east and south. Returns how
  // far the canoe went, in metres east and south, and how far it turned.
  update(dt: number, forward: number, turn: number, topSpeed: number, water: Water = STILL) {
    const wants = forward !== 0 || turn !== 0;
    // A stroke, once begun, is finished. A new one begins only if you're
    // still paddling, and takes its side and kind from what you want then.
    if (!this.stroking && wants) {
      this.stroking = true;
      this.phase = 0;
      this.strokes++;
      this.sweep = Math.sign(turn);
      this.back = forward < 0;
      // Turning, the paddle goes on the side away from the turn; otherwise it stays where it is.
      if (this.sweep) this.side = this.sweep > 0 ? 1 : -1;
    }
    // A turning stroke is as strong as you make it: it bites only while you
    // hold the turn, so a tap barely swings the bow and holding through the
    // pull swings it a full stroke's worth. Its push forward goes with it,
    // unless you're also paddling ahead.
    const bite = !this.sweep || Math.sign(turn) === this.sweep;
    let push = 0;
    if (this.stroking) {
      this.phase += dt / CYCLE;
      if (this.phase < PULL) push = Math.sin(Math.PI * this.phase / PULL);
      if (this.phase >= 1) { this.phase = 0; this.stroking = false; }
    }

    const ahead = { x: -Math.sin(this.heading), y: -Math.cos(this.heading) };
    const peak = RESPONSE * topSpeed / MEAN_PUSH;
    const drive = this.sweep ? SWEEP_DRIVE * (this.back ? -1 : 1) : this.back ? -BACK_DRIVE : 1;
    // Water drags the more the faster you go through it, so steady strokes
    // come to topSpeed through the water.
    const rx = this.vx - water.mid.x, ry = this.vy - water.mid.y;
    const along = rx * ahead.x + ry * ahead.y;
    const across = rx * -ahead.y + ry * ahead.x;
    const v = topSpeed > 0 ? along / topSpeed : 0;
    const drag = RESPONSE * topSpeed * (0.3 * v + 0.7 * v * Math.abs(v));
    const driving = bite || forward !== 0 ? push : 0;
    const newAlong = along + (driving * peak * drive - drag) * dt;
    const newAcross = across * Math.exp(-KEEL * dt);
    this.vx = water.mid.x + ahead.x * newAlong - ahead.y * newAcross;
    this.vy = water.mid.y + ahead.y * newAlong + ahead.x * newAcross;

    // The water turns the canoe as it would turn a stick lying in it: by how
    // much faster it pushes the bow sideways than the stern. Left is positive.
    const sideways = (w: { x: number; y: number }) => w.x * -ahead.y + w.y * ahead.x; // to the right
    const swirl = (sideways(water.stern) - sideways(water.bow)) / LENGTH;
    this.spin += ((bite ? push : 0) * SWEEP_TORQUE * this.sweep - SPIN_DRAG * (this.spin - swirl)) * dt;
    const turned = this.spin * dt;
    // The canoe turns under its momentum: what was ahead is now partly to the side.
    this.heading += turned;
    return { dx: this.vx * dt, dy: this.vy * dt, turned };
  }

  // Cuts a move short of stonework, sliding along it where it can. You sit at
  // (x, y), in metres; `hits` says whether there's stone at a spot. Only a part
  // of the hull newly coming up against stone counts, so you can always get off.
  fend(x: number, y: number, moved: { dx: number; dy: number; turned: number }, hits: (x: number, y: number) => boolean) {
    const end = (d: number, heading: number) => ({ x: x - Math.sin(heading) * d, y: y - Math.cos(heading) * d });
    let { dx, dy, turned } = moved;
    const before = this.heading - turned, was = end(BOW, before), swung = end(BOW, this.heading);
    if (hits(swung.x, swung.y) && !hits(was.x, was.y)) { this.heading = before; this.spin = 0; turned = 0; }
    const hull = [BOW, 0, STERN].map(d => end(d, this.heading)).filter(p => !hits(p.x, p.y));
    const clear = (mx: number, my: number) => !hull.some(p => hits(p.x + mx, p.y + my));
    if (!clear(dx, dy)) {
      if (clear(dx, 0)) { dy = 0; this.vy = 0; }
      else if (clear(0, dy)) { dx = 0; this.vx = 0; }
      else { dx = dy = 0; this.vx = this.vy = 0; }
    }
    return { dx, dy, turned };
  }
}
