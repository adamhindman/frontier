// A Lethmari village, for village.html. Their forebears floated the empire's
// timber down the rivers on great rafts, and got away on them with everyone they
// could carry. Many rafts did, and a village grew wherever one fetched up,
// against whatever of the empire's was at the water's edge: a fallen bridge, a
// quay, or only a stone to tie up to. The street runs out over the lake from
// there, or a little way out and along the river, the raft is their market and
// kitchen, and the huts stand in the water along lanes off it.
// Anything else goes by boat. Where everything is comes from lethmariPlan.ts,
// and no two seeds give the same village; what it looks like is in
// lethmariProps.ts. The shore is at about +z.

import * as THREE from 'three';
import { buildHome, type Home } from './homeShapes';
import { buildHumbleHome } from './humbleHomes';
import { CHIEF_AT, HUT_AT, RAFT, STREET, lengthOf, planLethmari, stretch, type LethmariPlan } from './lethmariPlan';
import { ABOARD, BLUE, CORAL, HUNTER_AT, LOADS, OCHRE, PIER_TOP, PLUM, SHORES, TEAL, WORKPLACES, arch, raft, pier, rack, type Drawn } from './lethmariProps';
import { OLD_STONES } from './masonry';
import { Builder } from './modelBuilder';
import type { Act } from './peopleMotion';
import { treeShape } from './trees';
import { fromPath, type Who } from './village';
import { within, type At, type Spot } from './villagePlan';
import { Waterside } from './waterside';

const soft = THREE.MathUtils.smoothstep;

export class LethmariVillage extends Waterside {
  readonly plan: LethmariPlan;

  constructor(material: THREE.Material, seed = '1', river = false) {
    const plan = planLethmari(seed, river);
    super(material, 'lethmari', plan.lake, seed);
    this.plan = plan;
    this.begin(this.build(seed));
  }

  private *build(seed: string) {
    const { plan } = this, b = new Builder(`lethmari-village${seed}`);
    this.walkways(b);
    yield;
    const homes: Home[] = [];
    for (const h of plan.huts) {
      const home = buildHumbleHome('lethmari', h.plan), at = within(h, HUT_AT.x, HUT_AT.z);
      this.house(home, at.x, at.z, h.facing, h.mirror);
      homes.push(home);
      yield;
    }
    const { chief } = plan, at = within(chief, CHIEF_AT.x, CHIEF_AT.z);
    this.house(buildHome('lethmari'), at.x, at.z, chief.facing, chief.mirror);
    yield;
    this.furnish();
    yield;
    this.shoreline(b);
    yield;
    this.put(b.build(), 0, 0, 0, false, 0);
    yield;
    plan.huts.forEach((h, i) => { if (h.sitter) { const at = within(h, HUT_AT.x, HUT_AT.z); this.sitOutside(homes[i], at.x, at.z, h.facing, h.mirror, { woman: i % 3 === 0 }); } });
    this.settle();
    yield;
    this.afloat();
  }

  // Draws something in its place, and lays what can be walked on in it and where its smoke rises.
  private draw(name: string, s: Spot, how: (b: Builder) => Drawn | void, y = 0) {
    const b = new Builder(`lethmari-${name}${this.seed}`), drawn = how(b);
    this.put(b.build(), s.x, s.z, s.facing, s.mirror, y);
    if (!drawn) return;
    for (const { from, to, w, y0, y1 } of drawn.planks) { const p = within(s, ...from), q = within(s, ...to); this.deck(p.x, p.z, q.x, q.z, w, y + y0, y + (y1 ?? y0)); }
    for (const { at: [x, sy, z], tall } of drawn.smoke) { const p = within(s, x, z); this.smokeAt(p.x, y + sy, p.z, tall); }
  }

  // The street and the lanes, where they're planks: the street starts on stone, where there is any.
  private walkways(b: Builder) {
    const { walks, planks } = this.plan;
    walks.forEach((w, i) => {
      const points = i === 0 ? stretch(w.points, planks, lengthOf(w.points)) : w.points;
      this.walkway(b, points.map(({ x, z }): [number, number] => [x, z]), w.w, STREET, w.rise ?? STREET, i !== 1 && (i === 0 || i % 2 === 0));
    });
  }

  private furnish() {
    const { way, shore, reach, piers, raft: boat, cover, trades, rack: hunter, arch: standing } = this.plan;
    this.draw('shore', shore, b => SHORES[way](b, shore.w, shore.d, reach, (x, z) => { const p = within(shore, x, z); return this.groundAt(p.x, p.z); }));
    // Piers, pointed against the current but for where the raft lies against them.
    piers.forEach((p, i) => this.draw(`pier ${i}`, p, b => { pier(b, 0, STREET - 0.04, [1, -1].filter(s => !this.besideRaft(p, s))); return { planks: [PIER_TOP], smoke: [] }; }));
    this.draw('raft', boat, b => raft(b, cover));
    this.spread(boat, [0.3, 8.5], RAFT.deck); // where lethmariProps.ts `raft` draws the blanket
    for (const t of trades) this.draw(t.kind, t, WORKPLACES[t.kind].draw, t.entry ? 0 : this.groundAt(t.x, t.z));
    this.draw('rack', hunter, rack, this.groundAt(hunter.x, hunter.z));
    if (standing) this.draw('arch', standing, arch);
  }

  // Whether the side of a pier given (+1 or -1, across it) is towards the raft, and alongside it.
  private besideRaft(p: Spot, side: number) {
    const { raft: boat } = this.plan, end = within(p, side * 4, 0);
    return Math.hypot(end.x - boat.x, end.z - boat.z) < 14 && (end.x - p.x) * (boat.x - p.x) + (end.z - p.z) * (boat.z - p.z) > 0;
  }

  // The land about, worn where it's walked, the old road paved near the water, trees, and reeds in the shallows.
  private shoreline(b: Builder) {
    const { road, trodden, rack: hunter, trades, trees, beds, way, gate } = this.plan, ashore = trades.filter(t => !t.entry);
    if (way !== 'landing') {
      const turned = gate.facing;
      for (let along = 1; along < 26; along += 1.2) for (let x = -2.2; x < 2.2;) {
        const w = b.random(1, 1.7), wander = Math.sin(along * 0.13) * 0.6, p = within(gate, x + w / 2 + wander, along);
        if (b.random() > 0.12 + along * 0.026 && fromPath(p.x, p.z, road) < 2.6) b.add(new THREE.BoxGeometry(w - 0.05, 0.3, 1.15).rotateY(turned).translate(p.x, this.groundAt(p.x, p.z) - 0.1 + b.random(-0.02, 0.02), p.z), OLD_STONES[Math.floor(b.random(0, 6))], 0.08);
        x += w;
      }
    }
    for (const { x, z, kind, size } of trees) {
      b.posed([x, this.groundAt(x, z) - 0.1, z], [0, x, 0], () => b.addColored(treeShape(kind).scale(size, size, size)));
      b.solid.push({ x, z, w: 0.9 * size, d: 0.9 * size, y0: this.groundAt(x, z), y1: this.groundAt(x, z) + 4 });
    }
    for (const { x, z, spread } of beds) this.reeds(b, x, z, spread, Math.round(spread * 26));
    this.country((x, z) => {
      const rough = Math.sin(x * 1.3 + z * 0.7) * Math.sin(z * 1.1 - x * 0.4) * 0.5 + Math.sin(x * 3.1) * Math.sin(z * 2.7) * 0.25;
      const near = (s: Spot, r: number) => 1 - soft(Math.hypot(x - s.x, z - s.z) + rough, r * 0.5, r * 1.3);
      const tracks = Math.min(...trodden.map(p => fromPath(x, z, p)));
      return Math.max(1 - soft(fromPath(x, z, road) + rough * 0.5, 1.8, 3.4), 1 - soft(tracks + rough * 0.4, 0.5, 1.5), near(hunter, 3), ...ashore.map(t => near(t, t.r * 0.8))) * 0.9;
    });
  }

  // ── Those who live there ────────────────────────────────────────────────────

  // Someone with a place in or by a spot, given from its own middle.
  private at(s: Spot, role: string, x: number, z: number, facing: number, act: Act, who: Who = {}) {
    const p = within(s, x, z);
    return this.add(role, p.x, p.z, s.facing + (s.mirror ? -facing : facing), act, who);
  }

  private settle() {
    const { chief, raft: boat, rack: hunter, trades, rounds, ends, walks, paths } = this.plan, either = () => this.rand() < 0.5;
    // Those you'd come to see.
    this.at(chief, 'the chief', -2.35, 3.2, 0.25, 'stand', { woman: either(), as: 'chief', dye: 0 });
    this.at(boat, 'the trader', ABOARD.trader[0], ABOARD.trader[1], 0, 'sit', { woman: either(), as: 'trader', dye: 1 });
    this.at(hunter, 'the hunter', HUNTER_AT[0], HUNTER_AT[1], Math.PI, 'work', { woman: either(), as: 'hunter', dye: 0 });
    this.at(boat, 'the bead-keeper', ABOARD.keeper[0], ABOARD.keeper[1], -0.2, 'stand', { woman: either(), as: 'keeper', dye: 2 });
    // Aboard.
    this.at(boat, 'the cook', ABOARD.cook[0], ABOARD.cook[1], Math.PI, 'work', { woman: either() });
    for (const [z, s, woman] of ABOARD.eating) if (this.rand() < 0.8) this.at(boat, 'someone eating', s * 0.93, z, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'sit', { woman });
    // At work.
    for (const t of trades) for (const { role, x, z, facing, act, ...who } of WORKPLACES[t.kind].hands) this.at(t, role, x, z, facing, act, who);
    // At the end of a lane, with a line in the water.
    ends.slice(0, 2).forEach((e, i) => this.dangle(i ? 'someone fishing' : 'a child fishing', e.x, e.z, e.facing, { child: i === 0, holds: 'rod' }));
    // Neighbours stopped to talk on a lane, and children running up and down another.
    const lanes = walks.slice(2);
    if (lanes.length) {
      const [a, c] = lanes[0].points, mid = { x: (a.x + c.x) / 2, z: (a.z + c.z) / 2 }, d = Math.atan2(c.x - a.x, c.z - a.z), aside = { x: Math.cos(d) * 0.45, z: -Math.sin(d) * 0.45 };
      this.add('a neighbour', mid.x + aside.x + Math.sin(d) * 0.5, mid.z + aside.z + Math.cos(d) * 0.5, d + Math.PI, 'talk', { woman: either() });
      this.add('a neighbour', mid.x + aside.x - Math.sin(d) * 0.5, mid.z + aside.z - Math.cos(d) * 0.5, d, 'stand', { woman: either() });
    }
    const run = lanes[lanes.length > 1 ? 1 : 0];
    if (run) for (let i = 0; i < 2; i++) {
      const there = run.points.map(({ x, z }, k) => ({ x, z, wait: k === run.points.length - 1 ? 1.5 + i : 0 })), back = there.slice(0, -1).reverse();
      this.add('a child', there[0].x, there[0].z, 0, 'walk', { child: true, woman: either(), route: [...there.slice(1), ...back.map(p => ({ ...p, wait: 0 }))] });
    }
    // Going about: to and from the land, and calling on each other.
    const way = paths[0].slice(2);
    this.add('someone going about', way[0].x, way[0].z, 0, 'walk', { woman: either(), route: [{ ...way[0], wait: 3 }, ...way.slice(1, -1), { ...way[way.length - 1], wait: 9, act: 'talk' }, ...way.slice(1, -1).reverse()] });
    for (const r of rounds) {
      const there = r.slice(1, -1).map(({ x, z }) => ({ x, z })), [from, to] = [r[0], r[r.length - 1]];
      this.add('someone going about', from.x, from.z, 0, 'walk', { woman: either(), route: [...there, { ...to, wait: 5 + this.rand() * 6, act: either() ? 'talk' : 'work' }, ...there.slice().reverse(), { ...from, wait: 3 + this.rand() * 6 }] });
    }
  }

  private afloat() {
    const { circuit, learning, pools, fishing } = this.plan, course = circuit.map(({ x, z }): [number, number] => [x, z]);
    const poling = (z: number) => ({ act: 'pole', z, holds: 'pole' } as const), loop = (p: At[]) => p.map(({ x, z }): [number, number] => [x, z]);
    this.boat({ hex: CORAL, course, start: 0.05, speed: 1.1, crew: [{ ...poling(-1.9), dye: 1 }, { act: 'sit', z: 0.86, woman: true }], load: LOADS.jar });
    this.boat({ hex: TEAL, long: 6, course, start: 0.38, speed: 1.1, crew: [{ ...poling(-2.1), woman: true, dye: 0 }], load: LOADS.sheaves });
    this.boat({ hex: OCHRE, course, start: 0.71, speed: 1.1, crew: [poling(-1.9)], load: LOADS.crates });
    // A child learning, among the houses, if there's room.
    if (learning) this.boat({ hex: BLUE, long: 4.2, course: loop(learning), speed: 0.7, crew: [{ act: 'pole', holds: 'pole', z: -1.4, child: true, woman: this.rand() < 0.5 }] });
    // Out with a line.
    this.boat({ hex: PLUM, x: fishing.x, z: fishing.z, facing: fishing.facing, crew: [{ act: 'sit', z: 0.86, holds: 'rod' }] });
    for (const p of pools) this.flock(loop(p), 4 + Math.floor(this.rand() * 3));
  }
}
