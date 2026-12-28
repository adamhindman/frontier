// The ancients' artifacts (artifacts.ts) as they lie on a stone in the ruins or
// on a trader's blanket: each stands on y = 0 at the origin, within SIZE.

import * as THREE from 'three';
import type { ArtifactId } from './artifacts';
import type { Builder } from './modelBuilder';

const BRONZE = '#8f6f3a', DARK = '#2c2a2b', STEEL = '#8b9296', COPPER = '#a4603a';

/** Width, height and depth, in metres. */
export const SIZE: Record<ArtifactId, [number, number, number]> = {
  worklight_lantern: [0.22, 0.36, 0.22], night_lenses: [0.26, 0.12, 0.2], mending_cuff: [0.2, 0.12, 0.2], shrieking_coil: [0.18, 0.24, 0.18],
  balance_wheel: [0.2, 0.2, 0.12], landmark_gem: [0.16, 0.11, 0.16], water_striders: [0.27, 0.1, 0.24], hunters_veil: [0.26, 0.11, 0.2],
};

const DRAW: Record<ArtifactId, (b: Builder) => void> = {
  // Dark red glass in a bronze frame, with a ring to carry it by.
  worklight_lantern(b) {
    b.drum(0, 0, 0, 0.1, 0.09, 0.04, BRONZE, 10).drum(0, 0.04, 0, 0.07, 0.07, 0.16, '#a32c18', 10, 0.8).drum(0, 0.2, 0, 0.09, 0.01, 0.07, BRONZE, 10);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.limb([[Math.cos(a) * 0.076, 0.04, Math.sin(a) * 0.076], [Math.cos(a) * 0.076, 0.2, Math.sin(a) * 0.076]], [0.006, 0.006], BRONZE, 4); }
    for (const y of [0.09, 0.145]) b.add(new THREE.TorusGeometry(0.074, 0.005, 4, 14).rotateX(Math.PI / 2).translate(0, y, 0), BRONZE);
    b.add(new THREE.TorusGeometry(0.035, 0.006, 5, 14).translate(0, 0.3, 0), BRONZE);
  },
  // Two dark lenses standing in their rims, the arms open behind them.
  night_lenses(b) {
    for (const s of [1, -1]) {
      b.add(new THREE.TorusGeometry(0.045, 0.007, 5, 16).translate(s * 0.06, 0.055, 0.07), STEEL);
      b.add(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 14).rotateX(Math.PI / 2).translate(s * 0.06, 0.055, 0.07), '#1d3a3c', 0.3);
      b.add(new THREE.BoxGeometry(0.008, 0.01, 0.15).translate(s * 0.108, 0.06, -0.005), STEEL);
      b.add(new THREE.BoxGeometry(0.01, 0.045, 0.012).rotateX(0.4).translate(s * 0.108, 0.04, -0.085), STEEL);
    }
    b.box(0, 0.06, 0.07, 0.034, 0.016, 0.02, BRONZE, false);
  },
  // Plates round in a ring, hinged on pins, open at the front.
  mending_cuff(b) {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.68 + i / 8 * 1.64);
      b.posed([Math.cos(a) * 0.072, 0, Math.sin(a) * 0.072], [0, Math.PI / 2 - a, 0], () => b.box(0, 0.008, 0, 0.044, 0.084, 0.014, i % 2 ? STEEL : '#7a8186', false));
      if (i < 8) { const p = a + Math.PI * 0.1025; b.drum(Math.cos(p) * 0.078, 0, Math.sin(p) * 0.078, 0.007, 0.007, 0.1, BRONZE, 6); }
    }
    for (const y of [0.03, 0.07]) b.add(new THREE.TorusGeometry(0.084, 0.004, 4, 20, Math.PI * 1.64).rotateX(Math.PI / 2).rotateY(-Math.PI * 0.68).translate(0, y, 0), DARK);
  },
  // Copper wire wound close about a dull core, standing on end.
  shrieking_coil(b) {
    b.drum(0, 0, 0, 0.075, 0.07, 0.025, DARK, 10).drum(0, 0.025, 0, 0.042, 0.042, 0.18, '#4b4d50', 10).drum(0, 0.195, 0, 0.055, 0.05, 0.02, DARK, 10).drum(0, 0.215, 0, 0.014, 0.009, 0.022, BRONZE, 8);
    for (let i = 0; i < 10; i++) b.add(new THREE.TorusGeometry(0.053, 0.0085, 5, 16).rotateX(Math.PI / 2 + 0.09).translate(0, 0.036 + i * 0.0165, 0), COPPER, 0.2);
  },
  // A round case on edge in its cradle, the wheel showing through slots, and the clip for your belt behind.
  balance_wheel(b) {
    const y = 0.1, turned = (g: THREE.BufferGeometry, z = 0) => g.rotateX(Math.PI / 2).translate(0, y, z);
    b.add(turned(new THREE.CylinderGeometry(0.088, 0.088, 0.05, 20)), BRONZE, 0.05);
    b.add(turned(new THREE.CylinderGeometry(0.066, 0.066, 0.056, 20)), DARK, 0.05);
    b.add(turned(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 20)), STEEL, 0.05);
    for (let i = 0; i < 3; i++) b.add(new THREE.BoxGeometry(0.15, 0.02, 0.068).rotateZ(i * Math.PI / 3 + 0.2).translate(0, y, 0), BRONZE);
    b.add(turned(new THREE.CylinderGeometry(0.018, 0.018, 0.08, 10)), DARK);
    b.box(0, 0, 0, 0.13, 0.022, 0.07, DARK, false).box(0, 0.05, -0.045, 0.05, 0.1, 0.01, STEEL, false);
  },
  // A great cut gem, sitting in a low bronze ring, with one side of it paler, where its light is.
  landmark_gem(b) {
    b.add(new THREE.TorusGeometry(0.05, 0.009, 5, 16).rotateX(Math.PI / 2).translate(0, 0.012, 0), BRONZE);
    b.add(new THREE.CylinderGeometry(0.076, 0.03, 0.05, 8).translate(0, 0.035, 0), '#14555c', 0.12, 0.15);
    b.add(new THREE.CylinderGeometry(0.044, 0.076, 0.035, 8).translate(0, 0.0775, 0), '#1f7a80', 0.12, 0.25);
    b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.002, 8).translate(0.012, 0.0955, 0.01), '#c9fff0', 0, 0.9);
  },
  // A pair, side by side: a long plate each, ribbed beneath, with jaws standing up to take a boot's sole.
  water_striders(b) {
    for (const s of [1, -1]) {
      const x = s * 0.068;
      b.box(x, 0.012, 0, 0.09, 0.008, 0.22, STEEL, false);
      for (const z of [-0.08, -0.03, 0.02, 0.07]) b.box(x, 0, z, 0.1, 0.012, 0.012, DARK, false);
      for (const side of [1, -1]) for (const z of [-0.07, 0.05]) {
        b.limb([[x + side * 0.042, 0.018, z], [x + side * 0.05, 0.05, z], [x + side * 0.036, 0.075, z]], [0.006, 0.006, 0.004], BRONZE, 5);
        b.drum(x + side * 0.042, 0.014, z, 0.009, 0.009, 0.014, DARK, 6);
      }
    }
  },
  // Mesh folded over on itself, each fold a slightly different grey, with its clasp on top.
  hunters_veil(b) {
    ['#5e6a68', '#77827c', '#66716f', '#858d84'].forEach((hex, i) =>
      b.posed([(i % 2 ? 0.006 : -0.004), i * 0.02, 0], [0, (i % 2 ? 0.05 : -0.04), 0], () => b.box(0, 0, 0, 0.24 - i * 0.012, 0.019, 0.18 - i * 0.01, hex, false)));
    for (let i = 0; i < 7; i++) b.box(-0.09 + i * 0.03, 0.079, 0, 0.002, 0.002, 0.14, '#a9b1ab', false);
    b.add(new THREE.TorusGeometry(0.018, 0.004, 5, 14).rotateX(Math.PI / 2).translate(0.03, 0.084, 0.04), BRONZE);
  },
};

export const drawArtifact = (b: Builder, id: ArtifactId) => DRAW[id](b);
