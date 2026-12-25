// Walks you round the ruins on the way to the City, for ruins.html (walkabout.ts
// has the URL parameters). Also seed, kind (such as town), and slope=0.1 to have
// them laid out as on a hillside. The views are the way in, the middle, and each carving.

import * as THREE from 'three';
import { randomRuinName } from '../ruins';
import { randomFrom } from './landmarks';
import { RUIN_KINDS } from './ruinKinds';
import { RuinSites } from './ruinSites';
import { Solids } from './solids';
import { params, setSeason, walkabout, type View } from './walkabout';

setSeason();
const seed = params.get('seed') ?? 'expedition-1', kind = RUIN_KINDS.find(k => k === params.get('kind')) ?? 'town';
const solids = new Solids(), sites = new RuinSites(seed, solids), slope = Number(params.get('slope') ?? 0);
const began = performance.now();
sites.sync([{ id: 'ruins_0', tile: { tileX: 0, tileY: 0 }, carvings: 5, kind, name: randomRuinName(randomFrom(seed)) }], 6, x => x * slope);
const laidOut = performance.now();
sites.update(0, 0, Infinity);

const { x, z } = sites.entranceOf('ruins_0')!, k = 1 + 9 / Math.hypot(x, z), views: Record<string, View> = { gate: [x * k, z * k, 0, 0], inside: [x * 0.72, z * 0.72, 0, 0] };
sites.carvingsOf('ruins_0').forEach((c, i) => {
  const out = new THREE.Vector3(0, 0, 1).applyQuaternion(c.quaternion);
  if (out.y > 0.9) out.set(Math.sin(c.rotation.y), 0, Math.cos(c.rotation.y));
  views[`carving ${i + 1}`] = [c.position.x + out.x * 1.8, c.position.z + out.z * 1.8, c.position.x, c.position.z, c.position.y - 0.7];
});
const go = (key: string, value: string) => { const p = new URLSearchParams(location.search); p.set(key, value); location.search = p.toString(); };
walkabout({
  group: sites.group, solids, views, first: 'gate', far: 170,
  buttons: [...RUIN_KINDS.map((name): [string, () => void] => [name, () => go('kind', name)]), ['another', () => go('seed', `expedition-${Math.floor(Math.random() * 1e4)}`)]],
  note: `${kind}: laid out in ${Math.round(laidOut - began)} ms, drawn in ${Math.round(performance.now() - laidOut)} ms`,
});
