// An Aurenni village, for village.html. They're the ancients' own descendants,
// too few now to build as their forebears did, living in the corners of what
// those forebears left: a town long broken, its paving still underfoot. The
// chief's house stands on the platform of an old temple, and every village keeps
// a lamp burning in some piece of the old work. Where everything is comes from
// aurenniPlan.ts, and no two seeds give the same village; what it looks like is
// in aurenniProps.ts. The way in is from about +z.

import * as THREE from 'three';
import { CHIEF_AT, RUINS, groundOf, paved, planAurenni, ruinAt, stepsFoot, type AurenniPlan } from './aurenniPlan';
import { COOK, FIRE_SEATS, GATES, HOLDERS, TABLE_SEATS, TOMB, TRADER_AT, WORKPLACES, colonnades, commonFire, longTable, paving, peltRack, podium, tomb, traderPlace } from './aurenniProps';
import { buildHome } from './homeShapes';
import { buildHumbleHome } from './humbleHomes';
import { Builder, SEASON } from './modelBuilder';
import type { Act } from './peopleMotion';
import { drawTree } from './trees';
import { turn } from './solids';
import { Village, fromPath, type Who } from './village';
import { within, type At, type Spot } from './villagePlan';

export class AurenniVillage extends Village {
  plan!: AurenniPlan;
  private seats!: number[]; // round the fire, as angles from +z
  private readonly stands: { at: At; facing: number }[][] = []; // where neighbours can stand outside each house

  constructor(material: THREE.Material, seed = '1') {
    super(material, 'aurenni', seed);
    this.begin(this.build(seed));
  }

  private *build(seed: string) {
    const p = this.plan = planAurenni(seed), n = 3 + Math.floor(this.rand() * 3), from = 0.9 + this.rand() * 0.4;
    this.seats = Array.from({ length: n }, (_, i) => from + i / n * (Math.PI * 2 - 1.8)); // none where the cook stands
    yield;
    this.worn();
    this.draw('podium', p.podium, b => podium(b, p.podium), 0); // it stands on the level, not on top of itself
    yield;
    this.house(buildHome('aurenni'), p.chief.x, p.chief.z, p.chief.facing, p.chief.mirror);
    yield;
    for (const [i, h] of p.houses.entries()) {
      const home = buildHumbleHome('aurenni', h.plan);
      this.house(home, h.x, h.z, h.facing, h.mirror);
      if (h.sitter) this.sitOutside(home, h.x, h.z, h.facing, h.mirror, { woman: i % 2 === 0 });
      this.stands.push(home.stand.map(({ at: [x, , z], facing }) => ({ at: within(h, x, z), facing: h.facing + (h.mirror ? -facing : facing) })));
      yield;
    }
    // What else of the old town stands about.
    for (const r of p.ruins) { const { kind, variant } = RUINS[r.kind], at = ruinAt(r); this.ruin(kind, variant, at.x, at.z, r.facing); yield; }
    if (p.milestone) this.ruin('milestone', this.rand() < 0.5 ? 'ball' : 'snapped', p.milestone.x, p.milestone.z, p.milestone.facing);
    yield;
    this.furnish();
    yield;
    this.settle();
  }

  override groundAt(x: number, z: number): number { return groundOf(this.plan, x, z) || super.groundAt(x, z); }

  // Draws something in its spot, turned as it should be, on the ground there or at y.
  private draw(name: string, { x, z, facing, mirror }: Spot, how: (b: Builder) => void, y?: number) {
    const b = new Builder(`aurenni-${name}${this.seed}`);
    how(b);
    this.put(b.build(), x, z, facing, mirror, y);
  }

  // Grass, worn to earth between the paving stones, where they walk and where
  // they work; and on top of the podium, a path to the chief's door.
  private worn() {
    const soft = THREE.MathUtils.smoothstep, { fire, table, paths, trades, edge, podium: pd } = this.plan;
    const half = Math.ceil(Math.max(...Array.from({ length: 60 }, (_, i) => edge(i * 0.105))) + 26);
    const worked: [At, number][] = [[fire, 4], [table, 4], ...trades.map((t): [At, number] => [t, t.walk])];
    this.turf(-half, -half, half, half, 0.03, 0.6, (x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.6 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.3;
      const path = 1 - soft(Math.min(...paths.map(p => fromPath(x, z, p))) + rough * 0.5, 0.5, 1.8);
      const work = Math.max(0, ...worked.map(([p, r]) => 1 - soft(Math.hypot(x - p.x, z - p.z) + rough, r * 0.5, r)));
      const stones = paved(this.plan, { x, z }) ? 0.75 + rough * 0.2 : 0;
      const fade = soft(Math.min(half - Math.abs(x), half - Math.abs(z)), 0, 8);
      return Math.min(0.95, Math.max(path * 0.85, work * 0.7, stones)) * fade;
    });
    const door = -pd.d / 2 + CHIEF_AT + 6;
    this.turf(-pd.w / 2 + 0.2, -pd.d / 2 + 0.2, pd.w / 2 - 0.2, pd.d / 2 - 0.2, pd.h + 0.03, 0.6, (x, z) => {
      const rough = Math.sin(x * 1.7 + z * 0.9) * Math.sin(z * 1.3 - x * 0.5) * 0.4;
      return 0.85 * (1 - soft(fromPath(x, z, [{ x: 0, z: pd.d / 2 }, { x: 0.6, z: door - 1 }, { x: 0.9, z: door - 3 }]) + rough, 0.6, 1.8));
    }, pd);
  }

  private furnish() {
    const p = this.plan, { fire, table, lamp, holder, gate, way, blanket, rack, trades, tombs, trees, houses } = p;
    // The paving, but not under the houses, which have their own.
    const under = (x: number, z: number) => houses.some(h => { const [qx, qz] = turn(x - h.x, z - h.z, -h.facing); return Math.abs(qx) < 5.2 && qz > -4.2 && qz < 7; }) || groundOf(p, x, z) > 0;
    const floor = new Builder(`aurenni-paving${this.seed}`);
    paving(floor, p.paving, under);
    this.put(floor.build(), 0, 0, 0, false, 0, this.flatMaterial());
    const standing = new Builder(`aurenni-colonnades${this.seed}`);
    colonnades(standing, p);
    this.put(standing.build(), 0, 0, 0, false, 0);

    this.draw('fire', fire, b => commonFire(b, this.seats));
    this.smokeAt(fire.x, 1.1, fire.z, 15);
    this.draw('table', table, b => b.during(SEASON.swept, () => longTable(b)));
    this.draw('lamp', lamp, HOLDERS[holder].draw);
    this.draw('gate', gate, GATES[way]);
    tombs.forEach((t, i) => this.draw(`tomb ${i}`, t, b => { tomb(b); b.wall(0, 0, TOMB.w, TOMB.w, TOMB.h); }));
    this.draw('blanket', blanket, traderPlace);
    this.spread(blanket);
    this.draw('rack', rack, b => peltRack(b, 0, -0.8));
    for (const t of trades) this.draw(t.kind, t, WORKPLACES[t.kind].draw);

    if (!trees.length) return;
    const b = new Builder(`aurenni-trees${this.seed}`);
    for (const { x, z, size, oak } of trees) {
      b.posed([x, -0.1, z], [0, x, 0], () => drawTree(b, oak ? 'oak' : 'birch', size));
      b.solid.push({ x, z, w: 0.9 * size, d: 0.9 * size, y0: -8, y1: 4 });
    }
    this.put(b.build(), 0, 0, 0, false, 0);
  }

  // Someone with a place in or by a spot, given from its own middle.
  private at(s: Spot, role: string, x: number, z: number, facing: number, act: Act, who: Who = {}) {
    const p = within(s, x, z);
    return this.add(role, p.x, p.z, s.facing + (s.mirror ? -facing : facing), act, who);
  }

  private settle() {
    const { chief, podium, blanket, rack, lamp, holder, fire, table, trades, houses, rounds } = this.plan, either = () => this.rand() < 0.5;
    // Those you'd come to see.
    this.at(chief, 'the chief', 1.4, 6.2, -0.15, 'stand', { woman: either(), as: 'chief', dye: 0 });
    this.at(blanket, 'the trader', TRADER_AT[0], TRADER_AT[1], 0, 'sit', { woman: either(), as: 'trader', dye: 1 });
    this.at(rack, 'the hunter', 0.1, 1.6, Math.PI, 'work', { woman: either(), as: 'hunter', dye: 1 });
    const [kx, kz, kf] = HOLDERS[holder].keeper;
    this.at(lamp, 'the lampkeeper', kx, kz, kf, 'stand', { woman: either(), as: 'keeper', dye: 0 });
    // Someone going up and down the podium's steps to the chief.
    const foot = stepsFoot(podium), top = within(chief, 0.9, 5);
    this.add('someone with business', foot.x, foot.z, 0, 'walk', { woman: either(), route: [{ ...within(podium, 0, podium.d / 2 - 1) }, { ...top, wait: 7, act: 'talk', facing: chief.facing + Math.PI }, { ...within(podium, 0, podium.d / 2 - 1) }, { ...foot, wait: 9 }] });

    // Round the fire and at the table.
    this.at(fire, 'the cook', COOK[0], COOK[1], COOK[2], 'work', { woman: either() });
    this.seats.forEach((a, i) => { if (i === 0 || this.rand() < 0.6) this.at(fire, 'someone at the fire', Math.sin(a) * (FIRE_SEATS - 0.32), Math.cos(a) * (FIRE_SEATS - 0.32), a + Math.PI, 'sit', { woman: either(), child: i === 2 }); });
    TABLE_SEATS.forEach(([x, z], i) => { if (i === 0 || this.rand() < 0.55) this.at(table, 'someone eating', x, z, z < 0 ? 0 : Math.PI, 'sit', { woman: either(), child: i === 5 }); });
    // Children chasing round outside the seats.
    const start = this.rand() * 6.28;
    for (let i = 0; i < 2; i++) {
      const stops = [0, 0.55, 1.1, 0.5].map((a, k) => { const r = k === 3 ? 3.4 : 3.9, q = within(fire, Math.sin(start + a + i * 0.12) * r, Math.cos(start + a + i * 0.12) * r); return { ...q, wait: k === 2 ? 1 + i * 0.7 : 0 }; });
      this.add('a child', stops[i].x, stops[i].z, 0, 'walk', { child: true, woman: either(), route: stops });
    }

    for (const t of trades) {
      const { hands, goats } = WORKPLACES[t.kind];
      for (const { role, x, z, facing, act, ...who } of hands) this.at(t, role, x, z, facing, act, who);
      for (const [x, z, facing] of goats ?? []) { const q = within(t, x, z); this.beast('goat', q.x, q.z, t.facing + facing, { size: 0.9 }); }
    }
    // Neighbours talking outside a house or two where nobody's sitting out.
    houses.forEach((h, i) => { if (!h.sitter && i < 4 && this.rand() < 0.6) this.stands[i].forEach(({ at, facing }, k) => this.add('a neighbour', at.x, at.z, facing, k ? 'stand' : 'talk', { woman: k === 0 })); });

    for (const way of rounds) {
      const there = way.slice(1, -1).map(({ x, z }) => ({ x, z })), [from, to] = [way[0], way[way.length - 1]];
      this.add('someone going about', from.x, from.z, 0, 'walk', { woman: either(), route: [...there, { ...to, wait: 5 + this.rand() * 6, act: either() ? 'talk' : 'work' }, ...there.slice().reverse(), { ...from, wait: 3 + this.rand() * 6 }] });
    }
  }
}
