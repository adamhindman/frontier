import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Place } from './journey';
import { Pins } from './pins';

// The pin picked in the middle of the view, with one `away` metres ahead of you, looking `pitch` degrees up and `yaw` to the left.
function picked(away: number, pitch: number, yaw = 0) {
  const camera = new THREE.PerspectiveCamera(18, 16 / 9, 0.1, 8000), pins = new Pins();
  camera.position.set(0, 1.7, 0);
  camera.rotation.set(THREE.MathUtils.degToRad(pitch), THREE.MathUtils.degToRad(yaw), 0, 'YXZ');
  camera.updateMatrixWorld();
  pins.update([{ id: 'pin_1', color: '' } as Place], () => new THREE.Vector3(0, 0, -away), camera.position, 8000);
  return pins.pick(640, 360, camera, 1280, 720)?.id ?? null;
}

describe('picking a pin', () => {
  it('finds its column, from far off or right beside it, looking up or down', () => {
    for (const [away, pitch] of [[1000, 1], [80, 5], [1.5, 0], [1.5, -10], [1.5, 40]]) expect(picked(away, pitch), `${away} m, ${pitch}°`).toBe('pin_1');
  });

  it('finds nothing to one side of it, below it or behind you', () => {
    expect(picked(80, 5, 5)).toBeNull();
    expect(picked(80, -10)).toBeNull();
    expect(picked(80, 5, 180)).toBeNull();
    expect(picked(1.5, -10, 180)).toBeNull();
  });
});
