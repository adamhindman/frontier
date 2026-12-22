// What you hold, such as the rifle or your sewing, is nearer than the world's
// camera can draw, so it's on a layer of its own and drawn over the finished
// view by a second camera.

import * as THREE from 'three';

const LAYER = 1;

// Puts everything in a group, lights too, on that layer.
export function bringNear(group: THREE.Object3D) {
  group.traverse(o => { o.layers.set(LAYER); (o as THREE.Mesh).frustumCulled = false; });
}

export class NearView {
  private camera = new THREE.PerspectiveCamera(70, 1, 0.02, 5);

  constructor() {
    this.camera.layers.set(LAYER);
    this.camera.matrixAutoUpdate = false;
  }

  // The world's lights shine on it too, all but those you carry.
  lightWith(scene: THREE.Scene, ...carried: THREE.Light[]) {
    scene.traverse(o => { if ((o as THREE.Light).isLight && !carried.includes(o as THREE.Light)) o.layers.enable(LAYER); });
  }

  // Compiles the shaders of what it draws (`held`), lit as it lights them, without waiting on them.
  compile(renderer: THREE.WebGLRenderer, scene: THREE.Scene, ...held: THREE.Object3D[]) {
    return Promise.all(held.map(o => renderer.compileAsync(o, this.camera, scene)));
  }

  // Draws it over what `camera` has just drawn of the scene.
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.camera.fov = camera.fov; this.camera.aspect = camera.aspect;
    this.camera.updateProjectionMatrix();
    this.camera.matrix.copy(camera.matrixWorld);
    this.camera.updateMatrixWorld(true);
    const { background, matrixWorldAutoUpdate } = scene;
    scene.background = null;
    scene.matrixWorldAutoUpdate = false;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, this.camera);
    renderer.autoClear = true;
    Object.assign(scene, { background, matrixWorldAutoUpdate });
  }
}
