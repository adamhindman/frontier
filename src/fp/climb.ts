// Hauling yourself out of the water onto low stonework, or up from the ground
// onto something low. Headless; where you can is Solids.ledge() and mantle().

import { smoothstep } from './terrain';

export interface Spot { x: number; y: number; eye: number } // tiles, and your eyes' height in metres

const SECONDS = 1.1;

export class Climb {
  private t = 0; // 0 to 1

  constructor(private from: Spot, private to: Spot) {}

  get done() { return this.t >= 1; }
  // How far you're bent over the stone, 0 to 1.
  get stoop() { return Math.sin(Math.PI * this.t); }

  // Where you are dt seconds on: a heave up out of the water, then over onto
  // the stone, then upright.
  update(dt: number): Spot {
    this.t = Math.min(1, this.t + dt / SECONDS);
    const { from, to, t } = this;
    const over = smoothstep(0.25, 0.85, t), up = 0.55 * smoothstep(0, 0.45, t) + 0.45 * smoothstep(0.5, 1, t);
    return { x: from.x + (to.x - from.x) * over, y: from.y + (to.y - from.y) * over, eye: from.eye + (to.eye - from.eye) * up };
  }
}
