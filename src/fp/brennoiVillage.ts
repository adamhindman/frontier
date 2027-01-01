// A Brennoi village, for village.html. Their forebears had left the empire and
// built a second capital, and hired Hargan riders to fight the first. The night
// before the battle, the soldiers of both sides hung up their arms in the trees
// and walked into the forest together. There are
// many such villages, and each is built round a great oak of its own, hung with
// arms handed down from the war, to stand for that night. It can't be seen from
// outside: the only way in is hidden, and turf roofs look like the forest floor.
// What arms can be spared are melted into bells, rung so that anyone still on
// the way home from the war can find a village. Where everything is comes from
// brennoiPlan.ts, and no two seeds give the same village; what it looks like is
// in brennoiProps.ts. The way in is from +z.

import * as THREE from 'three';
import { everything, planBrennoi, within, type At, type BrennoiPlan, type Spot } from './brennoiPlan';
import { FIRE_SEATS, FRAMES, GATES, LOFT, RAM_AT, RAM_LONG, TABLE_SEATS, WORKPLACES, bellString, commonFire, greatBell, lampPost, longTable, oak, ramLog } from './brennoiProps';
import { beam, buildHome } from './homeShapes';
import { buildHumbleHome, hearth } from './humbleHomes';
import { Builder, SEASON, type Point } from './modelBuilder';
import type { Act } from './peopleMotion';
import { fromPath, type Who } from './village';
import { blanket, peltRack } from './villageProps';
import { Woodland } from './woodland';

const BEYOND = 17; // metres the forest goes on past the thicket
const GATE_WIDE = { trunk: 3.6, hazels: 4.2, boulders: 5 }; // half of what each way in fills of the thicket

export class BrennoiVillage extends Woodland {
  plan!: BrennoiPlan;
  private things!: Spot[];
  private seats!: number[]; // round the fire, as angles from +z

  constructor(material: THREE.Material, seed = '1') {
    super(material, 'brennoi', seed);
    this.begin(this.build(seed));
  }

  private *build(seed: string) {
    const p = this.plan = planBrennoi(seed), n = 4 + Math.floor(this.rand() * 4), from = this.rand() * 6.28;
    this.things = everything(p);
    this.seats = Array.from({ length: n }, (_, i) => from + i / n * Math.PI * 2);
    yield;
    this.floor();
    this.house(buildHome('brennoi'), p.chief.x, p.chief.z, p.chief.facing, p.chief.mirror);
    yield;
    for (const [i, { x, z, facing, plan, mirror, sitter }] of p.houses.entries()) {
      const home = buildHumbleHome('brennoi', plan);
      this.house(home, x, z, facing, mirror);
      if (sitter) this.sitOutside(home, x, z, facing, mirror, { woman: i % 2 === 0 });
      yield;
    }
    this.draw('gate', p.gate, b => GATES[p.way](b, { fern: (...a) => this.fern(...a), toadstools: (...a) => this.toadstools(...a) }));
    yield;
    this.draw('oak', p.oak, b => oak(b, p.oak));
    if (p.swing) { const { x, z } = within(p.oak, -7, 0); this.swing([x, 10.5, z], 9.8, p.oak.facing + 0.15, { child: true, woman: this.rand() < 0.5 }); }
    yield;
    this.bell();
    yield;
    this.furnish();
    yield;
    this.grow();
    this.settle();
  }

  // Draws something in its spot, turned as it should be.
  private draw(name: string, { x, z, facing, mirror }: Spot, how: (b: Builder) => void) {
    const b = new Builder(`brennoi-${name}${this.seed}`);
    how(b);
    this.put(b.build(), x, z, facing, mirror);
  }

  // ── The forest ──────────────────────────────────────────────────────────────

  private grow() {
    const { gate, way, paths, edge } = this.plan, reach = Math.max(...Array.from({ length: 60 }, (_, i) => edge(i * 0.105)));
    this.wood(reach + BEYOND, (x, z) => Math.hypot(x, z) > edge(Math.atan2(x, z)) + BEYOND || this.cleared(x, z));
    const s = Math.sin(gate.facing), c = Math.cos(gate.facing);
    this.thicket(edge, (x, z) => { const dx = x - gate.x, dz = z - gate.z; return Math.abs(dx * c - dz * s) < GATE_WIDE[way] && Math.abs(dx * s + dz * c) < 8; });
    this.thicket(a => edge(a) + BEYOND - 3, (x, z) => fromPath(x, z, paths[0]) < 4);
  }

  // Where no tree grows.
  private cleared(x: number, z: number) {
    const { fire, oak, bell, gate, lamps, strings, deer, paths } = this.plan, near = (p: At, r: number) => Math.hypot(x - p.x, z - p.z) < r;
    const s = Math.sin(gate.facing), c = Math.cos(gate.facing), dx = x - gate.x, dz = z - gate.z;
    return near(fire, 13) || near(oak, 10.5) || near(bell, bell.r + 2) || this.things.some(t => near(t, t.r + 0.6)) || lamps.some(l => near(l, 1.5)) || strings.flat().some(p => near(p, 1.8)) || deer.some(d => near(d, 2))
      || (Math.abs(dx * c - dz * s) < 6 && Math.abs(dx * s + dz * c) < 10) || paths.some(p => fromPath(x, z, p) < 2.3);
  }

  // Leaf litter under the trees, grass in the glade, and bare earth where they walk.
  private floor() {
    const soft = THREE.MathUtils.smoothstep, { paths, fire, oak, trades, edge, yards } = this.plan;
    const half = Math.ceil(Math.max(...Array.from({ length: 60 }, (_, i) => edge(i * 0.105))) + BEYOND + 9), worn: [At, number][] = [[fire, 5.5], [oak, 5], ...trades.map((t): [At, number] => [t, t.walk * 0.9]), ...yards.map((y): [At, number] => [y, 4])];
    this.turf(-half, -half, half, half, 0.03, 0.64, (x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.6 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.3;
      const path = 1 - soft(Math.min(...paths.map(p => fromPath(x, z, p))) + rough * 0.5, 0.5, 1.8);
      const trodden = Math.max(...worn.map(([p, r]) => 1 - soft(Math.hypot(x - p.x, z - p.z) + rough, r * 0.5, r)));
      const litter = soft(Math.min(Math.hypot(x - fire.x, z - fire.z), Math.hypot(x - oak.x, z - oak.z)) + rough * 4, 9, 20) * 0.5 + 0.1 * rough;
      return Math.min(0.95, Math.max(path * 0.9, trodden * 0.85, litter, 0)) * soft(Math.min(half - Math.abs(x), half - Math.abs(z)), 0, 9);
    });
  }

  // ── What's in it ────────────────────────────────────────────────────────────

  private bell() {
    const { bell, frame } = this.plan, { at: [x, y, z], drop, draw } = FRAMES[frame], at = within(bell, x, z);
    this.draw('bell', bell, draw);
    this.hang(b => greatBell(b, drop, y), [at.x, y, at.z], drop * 2, frame === 'engine' ? 0.02 : 0.035, bell.facing);
    if (frame === 'ram') { const to = within(bell, RAM_AT[0], RAM_AT[2]); this.hang(ramLog, [to.x, RAM_AT[1], to.z], RAM_LONG * 2, 0.04, bell.facing); }
  }

  private furnish() {
    const { fire, table, trades, yards, lamps, strings } = this.plan;
    this.draw('fire', fire, b => commonFire(b, this.seats));
    this.smokeAt(fire.x, 1.4, fire.z, 18);
    if (table) this.draw('table', table, b => b.during(SEASON.swept, () => longTable(b)));
    this.draw('blanket', this.plan.blanket, b => blanket(b, 0, 0, ['#4c5a34', '#c9b98f']));
    this.spread(this.plan.blanket);
    this.draw('rack', this.plan.rack, b => peltRack(b, 0, -0.8));
    for (const t of trades) {
      const { draw, smoke, hives, hinds } = WORKPLACES[t.kind];
      this.draw(t.kind, t, draw);
      if (smoke) { const at = within(t, smoke.at[0], smoke.at[2]); this.smokeAt(at.x, smoke.at[1], at.z, smoke.tall); }
      if (hives) this.hum(hives.map(([x, z, s]): Point => { const at = within(t, x, z + 0.3); return [at.x, 0.6 * s, at.z]; }));
      for (const [x, z, facing] of hinds ?? []) { const at = within(t, x, z); this.beast('doe', at.x, at.z, t.facing + facing, { size: 0.85 }); }
    }
    yards.forEach((y, i) => this.draw(`yard ${i}`, y, i % 2 ? chopping : yardFire));
    yards.forEach((y, i) => { if (i % 2 === 0) this.smokeAt(y.x, 0.8, y.z, 9); });

    const b = new Builder(`brennoi-village${this.seed}`);
    lamps.forEach(({ x, z, facing }, i) => lampPost(b, x, z, facing, i % 2 ? 'riders' : 'empire'));
    for (const [p, q] of strings) bellString(b, [p.x, b.random(3.7, 4.2), p.z], [q.x, b.random(3.7, 4.2), q.z]);
    if (lamps.length + strings.length) this.put(b.build(), 0, 0, 0);
  }

  // ── Who lives here ──────────────────────────────────────────────────────────

  // Someone with a place in or by a spot, given from its own middle.
  private at(s: Spot, role: string, x: number, z: number, facing: number, act: Act, who: Who = {}) {
    const p = within(s, x, z);
    return this.add(role, p.x, p.z, s.facing + (s.mirror ? -facing : facing), act, who);
  }

  private settle() {
    const { chief, blanket, rack, bell, frame, oak, fire, table, trades, yards, houses, rounds, deer, swing } = this.plan, either = () => this.rand() < 0.5;
    this.at(chief, 'the chief', 1.4, 7.2, 0.3, 'stand', { woman: either(), as: 'chief', dye: 0 });
    this.at(blanket, 'the trader', 0, -1.4, 0, 'sit', { woman: either(), as: 'trader', dye: 1 });
    this.at(rack, 'the hunter', 0.1, 1.6, Math.PI, 'work', { woman: either(), as: 'hunter', dye: 2 });
    const { at: [bx, , bz], keeper: [kx, kz] } = FRAMES[frame];
    this.at(bell, 'the bell-keeper', kx, kz, Math.atan2(bx - kx, bz - kz), 'stand', { woman: either(), as: 'keeper', dye: 2 });
    if (oak.loft) this.at(oak, 'the watch', Math.sin(0.45) * 3.7, Math.cos(0.45) * 3.7, 0.35, 'stand', { woman: either(), dye: 0 }).position.y = LOFT.y;
    if (swing) this.at(oak, 'a child', -8.6, -2.1, 0.9, 'talk', { child: true, woman: either() }); // waiting for a turn on it

    const sitting = this.seats.filter((_, i) => i === 0 || this.rand() < 0.7);
    sitting.forEach((a, i) => this.at(fire, 'someone at the fire', Math.sin(a) * (FIRE_SEATS - 0.32), Math.cos(a) * (FIRE_SEATS - 0.32), a + Math.PI, 'sit', { woman: either(), child: i === 2 }));
    this.at(fire, 'the cook', 0.2, -1.5, 0, 'work', { woman: either() });
    if (table) TABLE_SEATS.forEach(([x, z], i) => { if (i === 0 || this.rand() < 0.7) this.at(table, 'someone at the table', x, z, z < 0 ? 0 : Math.PI, 'sit', { woman: either(), child: i === 4 }); });
    for (const t of trades) for (const { role, x, z, facing, act, ...who } of WORKPLACES[t.kind].hands) this.at(t, role, x, z, facing, act, who);
    yards.forEach((y, i) => i % 2 ? this.at(y, 'someone cutting wood', -0.1, 0.95, Math.PI, 'work', { woman: either() }) : this.at(y, 'a neighbour', 1.28, 0, -Math.PI / 2, 'sit', { woman: either() }));
    houses.filter(h => !h.sitter).slice(0, 2).forEach(h => { this.at(h, 'a neighbour', 0.4, 4.9, Math.PI / 2, 'talk', { woman: either() }); this.at(h, 'a neighbour', 1.6, 4.9, -Math.PI / 2, 'stand', { woman: either() }); });

    for (const way of rounds) {
      const there = way.slice(1, -1).map(({ x, z }) => ({ x, z })), [from, to] = [way[0], way[way.length - 1]];
      this.add('someone going about', from.x, from.z, 0, 'walk', { woman: either(), route: [...there, { ...to, wait: 5 + this.rand() * 6, act: either() ? 'talk' : 'work' }, ...there.slice().reverse(), { ...from, wait: 3 + this.rand() * 6 }] });
    }
    // Children chasing round the backs of the seats.
    const start = this.rand() * 6.28;
    for (let i = 0; i < 2; i++) {
      const stops = [0, 0.55, 1.1, 0.5].map((a, k) => { const r = k === 3 ? 4.5 : 5.2; return { x: fire.x + Math.sin(start + a + i * 0.12) * r, z: fire.z + Math.cos(start + a + i * 0.12) * r, wait: k === 2 ? 1 + i * 0.7 : 0 }; });
      this.add('a child', stops[i].x, stops[i].z, 0, 'walk', { child: true, woman: either(), route: stops });
    }
    for (const d of deer) this.beast('doe', d.x, d.z, this.rand() * 6.28); // so used to them that they come in to graze
  }
}

// What the houses of a hollow share: a fire with a log by it, or somewhere to cut wood.
function yardFire(b: Builder) {
  hearth(b, 0, 0);
  b.posed([1.6, 0.25, 0], [Math.PI / 2, 0, 0], () => b.drum(0, -0.9, 0, 0.24, 0.22, 1.8, '#6b4f36', 9)).wall(1.6, 0, 0.45, 1.8, 0.5);
  for (const [x, z] of [[-0.9, 1.1], [-1.2, -0.7]]) b.drum(x, 0, z, 0.26, 0.24, 0.42, '#755a3e', 9).wall(x, z, 0.4, 0.4, 0.42);
}

function chopping(b: Builder) {
  b.drum(0, 0, 0, 0.36, 0.33, 0.5, '#755a3e', 10).wall(0, 0, 0.6, 0.6, 0.5);
  beam(b, [0.05, 0.5, 0], [0.5, 1.05, 0.1], 0.025, '#a0713f'); b.box(0.02, 0.46, 0, 0.22, 0.14, 0.04, '#55585a', false);
  for (let k = 0; k < 5; k++) for (let i = 0; i < 8 - k; i++) b.posed([-0.9 + i * 0.26 + k * 0.13, 0.12 + k * 0.21, -1.35], [Math.PI / 2, 0, 0], () => b.drum(0, -0.35, 0, 0.12, 0.12, 0.7, (i + k) % 3 ? '#7a5a3c' : '#c69a63', 7));
  b.wall(0, -1.35, 2.2, 0.8, 1);
  for (let i = 0; i < 14; i++) b.posed([b.random(-1.1, 1.1), 0.05, b.random(-0.6, 0.9)], [b.random(-0.3, 0.3), b.random(0, 6), 0], () => b.box(0, 0, 0, 0.2, 0.03, 0.07, '#c69a63', false));
}
