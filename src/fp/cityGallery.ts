// Walks you round the City, for city.html (walkabout.ts has the URL parameters).
// Also seed, at (one of City.VIEWS, such as observatory), and sizes, which lists
// how big each mesh is.

import * as THREE from 'three';
import { City } from './city';
import { Solids } from './solids';
import { params, setSeason, walkabout } from './walkabout';

setSeason();
const solids = new Solids(), city = new City(params.get('seed') ?? 'expedition-1', 0, 0, 0, 0, { warm: false, species: ['oak', 'birch'] }, solids);
const began = performance.now();
city.update(0, 0, 0, Infinity);
walkabout({ group: city.group, solids, views: City.VIEWS, first: 'gate', far: 300, note: `built in ${Math.round(performance.now() - began)} ms, ${city.plan.lots.length} lots` });
if (params.has('sizes')) console.warn(city.group.children.map(o => Math.round((o as THREE.Mesh).geometry.getAttribute('position').count / 3000)).join(' '));
