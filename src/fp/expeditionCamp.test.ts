import * as THREE from 'three';
import { beforeAll, expect, it } from 'vitest';
import { GIFTS, WAY_IN, YOU, isInTent } from './commodoresTent';
import { ExpeditionCamp, campTalk } from './expeditionCamp';
import { ITEMS } from './inventory';
import { besideYou } from './pinning';

// Smoke's puffs are painted on a canvas, which there isn't one of here.
beforeAll(() => {
  const context = { createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} };
  (globalThis as { document?: unknown }).document ??= { createElement: () => ({ getContext: () => context }) };
});

it('leaves the way clear to walk in to be briefed', () => {
  const { solids, commodore } = new ExpeditionCamp(new THREE.MeshBasicMaterial());
  const tentZ = commodore.home.z - 1.45; // the tent's middle, in the camp's frame: he stands that far behind it
  expect(WAY_IN[WAY_IN.length - 1]).toEqual(YOU);
  for (const [i, to] of WAY_IN.slice(1).entries()) for (let t = 0; t <= 1; t += 0.01) {
    const from = WAY_IN[i], x = from.x + (to.x - from.x) * t, z = tentZ + from.z + (to.z - from.z) * t;
    expect(solids.blocked(x, z, 0.1, 0.4), `${x}, ${z}`).toBe(false);
  }
});

it('leaves the way clear to the Commodore at the City too, where he pins a medal on you', () => {
  const camp = new ExpeditionCamp(new THREE.MeshBasicMaterial(), null), { solids, commodore } = camp;
  const tentZ = commodore.home.z - 1.45;
  for (let z = -20; z <= tentZ + YOU.z; z += 0.1) expect(solids.blocked(0.7, z, 0.1, 0.4), `${z}`).toBe(false);
  const eye = new THREE.Vector3(YOU.x, 1.7, tentZ + YOU.z);
  camp.pinMedal(eye);
  expect(camp.watching).not.toBeNull();
  let held = 0, nearest = Infinity;
  for (; camp.watching && held < 60; held += 0.05) {
    camp.update(0.05, held, 1, eye);
    nearest = Math.min(nearest, Math.hypot(commodore.person.position.x - eye.x, commodore.person.position.z - eye.z));
  }
  expect(held).toBeGreaterThan(3);
  expect(held).toBeLessThan(25);
  expect(nearest).toBeLessThan(1.2); // within arm's reach
  expect(nearest).toBeGreaterThan(0.3);
});

it('never has him pin it on you from too near, or from inside the table, wherever you stand', () => {
  const camp = new ExpeditionCamp(new THREE.MeshBasicMaterial(), null), { solids, commodore } = camp, tentZ = commodore.home.z - 1.45, floor = 0.1;
  // Everywhere in the tent you can walk to from where you're briefed, a quarter of a metre at a time.
  const reached = new Map([['', YOU]]);
  for (const from of reached.values()) for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]]) {
    const to = { x: from.x + dx, z: from.z + dz }, key = `${to.x.toFixed(2)},${to.z.toFixed(2)}`;
    if (!reached.has(key) && isInTent(to.x, to.z) && !solids.blocked(to.x, tentZ + to.z, floor)) reached.set(key, to);
  }
  let tried = 0;
  for (const you of reached.values()) {
    const { x, z } = you;
    if (Math.hypot(x - commodore.home.x, tentZ + z - commodore.home.z) > 4) continue; // too far to speak to him
    tried++;
    const at = besideYou(you, (a, b) => !solids.blocked(a, tentZ + b, floor));
    expect(Math.hypot(at.x - x, at.z - z), `${x}, ${z}`).toBeGreaterThan(0.84);
    expect(solids.blocked(at.x, tentZ + at.z, floor), `${x}, ${z}`).toBe(false);
  }
  expect(tried).toBeGreaterThan(20);
});

it('sends joints measured from the person, however far off they are', () => {
  const { commodore: { person } } = new ExpeditionCamp(new THREE.MeshBasicMaterial(), null), joints = () => { person.updateMatrixWorld(true); person.skeleton.update(); return [...person.skeleton.boneMatrices!]; };
  const here = joints();
  person.position.set(34_446.123, 7.5, 100_164.456);
  joints().forEach((v, i) => expect(Math.abs(v - here[i])).toBeLessThan(1e-5));
});

it('has something to say for everyone in either camp', () => {
  for (const offing of [undefined, null]) {
    const camp = new ExpeditionCamp(new THREE.MeshBasicMaterial(), offing);
    for (const { role } of camp.people) expect(campTalk(role, 0, offing === null).lines[0], role).not.toBe('“Good luck out there.”');
  }
  for (const { id } of GIFTS) expect(ITEMS).toHaveProperty(id);
});
