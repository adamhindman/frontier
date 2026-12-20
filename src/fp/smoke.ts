// Smoke from a hearth or chimney: soft puffs that rise, spread and thin out
// downwind. Landmark smoke (createPlumeMaterial) is for things the size of hills.

import * as THREE from 'three';

let puff: THREE.Texture | null = null;
function puffTexture() {
  if (puff) return puff;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, fade = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,0.8)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 64, 64);
  return puff = new THREE.CanvasTexture(c);
}

export class Smoke extends THREE.Group {
  // tall is how high it rises, in metres.
  constructor(private tall = 9) {
    super();
    for (let i = 0; i < 22; i++) this.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), transparent: true, depthWrite: false, fog: false })));
  }

  // daylight is how brightly it's lit, 0 to 1.
  update(time: number, daylight: number) {
    const k = this.tall / 9;
    this.children.forEach((o, i) => {
      const s = o as THREE.Sprite, age = (time * 0.06 / k ** 0.6 + i / this.children.length) % 1;
      s.position.set((age ** 1.5 * 5 + Math.sin(i * 9 + age * 5) * 0.25 * age) * k, age * this.tall, age ** 1.5 * 1.6 * k);
      s.scale.setScalar(0.4 + age * 2.4 * k);
      s.material.opacity = 0.85 * Math.min(1, age * 12) * (1 - age);
      s.material.color.setScalar(0.015 + 0.34 * daylight ** 2);
    });
  }
}
