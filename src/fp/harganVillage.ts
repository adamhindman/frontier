// A Hargan village, for village.html. Their forebears were the horsemen who
// fought the empire: its invaders, or its heirs, depending on who you ask
// (peoples.ts). They still camp as cavalry did: carts drawn up in order,
// a riding way through the middle, the chief's hall at its head and the common
// fire before it, and riders going round outside. All of it is on wheels, and
// the grass grows back when they go. Where everything is comes from
// harganPlan.ts, and no two seeds give the same village; what it looks like is
// in harganProps.ts. The way in is from about +z.

import * as THREE from 'three';
import { CART_AT, planHargan, type HarganPlan } from './harganPlan';
import { BLUE, CREAM, FIRE_SEATS, GATES, GROOM, OCHRE, RED, SEATS, STANDS, TIED, TRADER_AT, WORKPLACES, commonFire, horseLine, oldStandard, peltRack, standard, traderPlace } from './harganProps';
import { buildHome } from './homeShapes';
import { buildHumbleHome } from './humbleHomes';
import { Builder } from './modelBuilder';
import type { Act } from './peopleMotion';
import { drawTree } from './trees';
import { Village, fromPath, type Who } from './village';
import { front, within, type At, type Spot } from './villagePlan';

const BANNERS = [[RED, CREAM, OCHRE], [BLUE, OCHRE, CREAM], ['#6d2f3c', CREAM, '#4d6b62']];

export class HarganVillage extends Village {
  plan!: HarganPlan;
  private seats!: typeof SEATS;

  constructor(material: THREE.Material, seed = '1') {
    super(material, 'hargan', seed);
    this.begin(this.build(seed));
  }

  private *build(seed: string) {
    const p = this.plan = planHargan(seed);
    this.seats = SEATS.filter((_, i) => i < 2 || this.rand() < 0.75);
    yield;
    this.worn();
    this.house(buildHome('hargan'), p.chief.x, p.chief.z, p.chief.facing, p.chief.mirror);
    yield;
    for (const [i, c] of p.carts.entries()) {
      const at = within(c, -CART_AT, 0), home = buildHumbleHome('hargan', c.plan);
      this.house(home, at.x, at.z, c.facing, c.mirror);
      if (c.sitter) this.sitOutside(home, at.x, at.z, c.facing, c.mirror, { woman: i % 2 === 0 });
      yield;
    }
    // An emperor's statue, one of many their forebears pulled down. They like to camp by one.
    if (p.statue) this.ruin('toppled_statue', 'fallen', p.statue.x, p.statue.z, p.statue.facing);
    yield;
    this.furnish();
    yield;
    this.settle();
  }

  // Draws something in its spot, turned as it should be.
  private draw(name: string, { x, z, facing, mirror }: Spot, how: (b: Builder) => void) {
    const b = new Builder(`hargan-${name}${this.seed}`);
    how(b);
    this.put(b.build(), x, z, facing, mirror);
  }

  // Grass trodden away where they ride, walk, tie horses and school them, and
  // the ruts of the carts that brought them.
  private worn() {
    const soft = THREE.MathUtils.smoothstep, { fire, chief, gate, paths, circuit, line, trades, edge } = this.plan;
    const half = Math.ceil(Math.max(...circuit.map(c => Math.hypot(c.x, c.z))) + 26), way = [fire, paths[0][4]], door = front(chief), ruts = paths[0].slice(0, 4);
    const ring = trades.find(t => t.kind === 'school'), worked = trades.filter(t => t !== ring), tied = [within(line, -6, -0.7), within(line, 4, -0.7)];
    this.turf(-half, -half, half, half, 0.03, 0.6, (x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.6 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.3, near = (p: At) => Math.hypot(x - p.x, z - p.z);
      const riding = 1 - soft(fromPath(x, z, way) + rough, 1.6, 5);
      const hearth = 1 - soft(near(fire) + rough, 3, 6.5), steps = 1 - soft(near(door) + rough, 1.5, 4.5);
      const path = 1 - soft(Math.min(...paths.map(p => fromPath(x, z, p))) + rough * 0.5, 0.5, 1.8);
      const track = Math.hypot(x, z) > edge(Math.atan2(x, z)) - 6 ? 1 - soft(fromPath(x, z, circuit, true) + rough * 0.5, 0.4, 1.7) : 0;
      const schooled = ring ? 1 - soft(Math.abs(near(ring) - 5.6) + rough * 0.4, 0.5, 1.5) : 0;
      const horses = 1 - soft(fromPath(x, z, tied) + rough, 1, 3);
      const work = Math.max(0, ...worked.map(t => 1 - soft(near(t) + rough, t.walk * 0.5, t.walk)));
      const rut = (1 - soft(Math.abs(fromPath(x, z, ruts) - 1.05), 0.15, 0.5)) * (1 - soft(near(gate), 16, 40));
      const fade = soft(Math.min(half - Math.abs(x), half - Math.abs(z)), 0, 8);
      return Math.min(1, Math.max(riding, hearth, steps, path * 0.85, track * 0.8, schooled, horses, work * 0.7, rut * 0.8)) * fade * 0.95;
    });
  }

  private furnish() {
    const { gate, way, fire, horn, stand, rag, standards, blanket, rack, line, trades, birches } = this.plan;
    this.draw('gate', gate, GATES[way]);
    this.draw('fire', fire, b => commonFire(b, this.seats));
    this.smokeAt(fire.x, 1.3, fire.z, 17);
    this.draw('horn', horn, STANDS[stand].draw);
    this.draw('rag', rag, oldStandard);
    standards.forEach((s, i) => this.draw(`standard ${i}`, s, b => standard(b, 0, 0, s.h, BANNERS[s.hue])));
    this.draw('blanket', blanket, traderPlace);
    this.spread(blanket);
    this.draw('rack', rack, b => peltRack(b, 0, -0.8));
    this.draw('line', line, horseLine);
    for (const t of trades) {
      const { draw, smoke } = WORKPLACES[t.kind];
      this.draw(t.kind, t, draw);
      if (smoke) { const at = within(t, smoke.at[0], smoke.at[2]); this.smokeAt(at.x, smoke.at[1], at.z, smoke.tall); }
    }
    if (!birches.length) return;
    const b = new Builder(`hargan-birches${this.seed}`);
    for (const { x, z, size } of birches) {
      b.posed([x, -0.1, z], [0, x, 0.06], () => drawTree(b, 'birch', size));
      b.solid.push({ x, z, w: 0.7, d: 0.7, y0: 0, y1: 4 });
    }
    this.put(b.build(), 0, 0, 0);
  }

  // Someone with a place in or by a spot, given from its own middle.
  private at(s: Spot, role: string, x: number, z: number, facing: number, act: Act, who: Who = {}) {
    const p = within(s, x, z);
    return this.add(role, p.x, p.z, s.facing + (s.mirror ? -facing : facing), act, who);
  }

  private settle() {
    const { chief, blanket, rack, horn, stand, fire, line, trades, carts, rounds, circuit, herd } = this.plan, either = () => this.rand() < 0.5;
    // Those you'd come to see.
    this.at(chief, 'the chief', 1.6, 7.2, -0.15, 'stand', { woman: either(), as: 'chief', dye: 0 });
    this.at(blanket, 'the trader', TRADER_AT[0], TRADER_AT[1], 0, 'sit', { woman: either(), as: 'trader', dye: 1 });
    this.at(rack, 'the hunter', 0.1, 1.6, Math.PI, 'work', { woman: either(), as: 'hunter', dye: 2 });
    const [kx, kz, kf] = STANDS[stand].keeper;
    this.at(horn, 'the horn-keeper', kx, kz, kf, 'stand', { woman: either(), as: 'keeper', dye: 2 });

    // Round the fire, and the cook at the cauldron.
    this.seats.forEach(({ a }, i) => { if (i === 0 || this.rand() < 0.7) this.at(fire, 'someone at the fire', Math.sin(a) * (FIRE_SEATS - 0.3), Math.cos(a) * (FIRE_SEATS - 0.3), a + Math.PI, 'sit', { woman: either(), child: i === 3 }); });
    this.at(fire, 'the cook', 0.75, 0.95, Math.PI, 'work', { woman: either() });
    // Children chasing round the backs of the seats.
    const start = this.rand() * 6.28;
    for (let i = 0; i < 2; i++) {
      const stops = [0, 0.55, 1.1, 0.5].map((a, k) => { const r = k === 3 ? 4.5 : 5.2, p = within(fire, Math.sin(start + a + i * 0.12) * r, Math.cos(start + a + i * 0.12) * r); return { ...p, wait: k === 2 ? 1 + i * 0.7 : 0 }; });
      this.add('a child', stops[i].x, stops[i].z, 0, 'walk', { child: true, woman: either(), route: stops });
    }

    // At the rope: some saddled, one being brushed.
    for (const [x, z, f, saddle] of TIED) { const p = within(line, x, z); this.beast('horse', p.x, p.z, line.facing + (line.mirror ? -f : f), { saddle }); }
    this.at(line, 'a groom', GROOM[0], GROOM[1], GROOM[2], 'work', { woman: either() });
    for (const t of trades) {
      const { hands, school } = WORKPLACES[t.kind];
      for (const { role, x, z, facing, act, ...who } of hands) this.at(t, role, x, z, facing, act, who);
      if (school) this.school(t.x, t.z, school.r, school.speed, { dye: 1, woman: either() });
    }
    // Neighbours talking at a cart or two where nobody's sitting out.
    carts.filter(c => !c.sitter).slice(0, 2).forEach(c => { this.at(c, 'a neighbour', -0.1, 4.6, Math.PI / 2, 'talk', { woman: either() }); this.at(c, 'a neighbour', 1.1, 4.6, -Math.PI / 2, 'stand', { woman: either() }); });

    for (const way of rounds) {
      const there = way.slice(1, -1).map(({ x, z }) => ({ x, z })), [from, to] = [way[0], way[way.length - 1]];
      this.add('someone going about', from.x, from.z, 0, 'walk', { woman: either(), route: [...there, { ...to, wait: 5 + this.rand() * 6, act: either() ? 'talk' : 'work' }, ...there.slice().reverse(), { ...from, wait: 3 + this.rand() * 6 }] });
    }

    // On horseback round the outside: one at a trot, a child on a pony keeping up behind, and perhaps another.
    const n = circuit.length, first = Math.floor(this.rand() * n), on = (k: number) => circuit[(k + n) % n];
    this.ride(circuit, on(first).x, on(first).z, 3.3, { saddle: RED, next: (first + 1) % n, woman: either() });
    this.ride(circuit, on(first - 2).x, on(first - 2).z, 3.3, { child: true, woman: either(), size: 0.72, saddle: OCHRE, next: (first - 1 + n) % n });
    if (this.rand() < 0.6) { const k = first + Math.floor(n / 2); this.ride(circuit, on(k).x, on(k).z, 3.3, { woman: either(), saddle: BLUE, next: (k + 1) % n }); }
    // Mares and foals loose beyond.
    for (const { x, z, facing, size } of herd) this.beast('horse', x, z, facing, { size });
  }
}
